import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import User from "../models/user.js";
import Story from "../models/Story.js";
import Song from "../models/Song.js";
import Meme from "../models/Meme.js";
import Contribution from "../models/Contribution.js";
import Follow from "../models/Follow.js";
import Notification from "../models/Notification.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

// GET /api/authors/:id - Get author details and live statistics
router.get("/:id", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ success: false, message: "Author not found" });
        }

        // Increment profile views if visitor is not the profile owner
        const authHeader = req.headers.authorization;
        let visitorId = null;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            try {
                const token = authHeader.split(" ")[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || "storyweave_secret_key_123");
                visitorId = decoded.id;
            } catch (e) {
                // Ignore invalid tokens
            }
        }

        if (!visitorId || visitorId !== user._id.toString()) {
            user.totalProfileViews = (user.totalProfileViews || 0) + 1;
            user.profileViews = (user.profileViews || 0) + 1;
            await user.save();
        }

        const userId = user._id;

        // Common queries supporting backwards compatibility with authorName and username
        const authorMatch = [
            { authorId: userId },
            { author: user.authorName },
            { author: user.username }
        ];

        const storyQuery = { $or: authorMatch, status: { $ne: "draft" } };
        const songQuery = { $or: authorMatch, status: { $ne: "draft" } };
        const memeQuery = {
            $or: [
                { author: userId },
                { authorName: user.authorName },
                { authorName: user.username }
            ]
        };

        // Perform dynamic aggregations for live stats
        // 1. Stories published count
        const totalStories = await Story.countDocuments(storyQuery);

        // 2. Songs published count
        const totalSongs = await Song.countDocuments(songQuery);

        // 3. Memes published count
        const totalMemes = await Meme.countDocuments(memeQuery);

        // 4. Total Posts (sum of published stories, songs, and memes)
        const totalPosts = totalStories + totalSongs + totalMemes;

        // Fetch posts for calculating likes and contributions
        const [userStories, userSongs, userMemes] = await Promise.all([
            Story.find(storyQuery).select("likes views contributions"),
            Song.find(songQuery).select("likes views contributions"),
            Meme.find(memeQuery).select("likes views")
        ]);

        const storyLikes = userStories.reduce((acc, s) => acc + (s.likes || 0), 0);
        const storyViews = userStories.reduce((acc, s) => acc + (s.views || 0), 0);

        const songLikes = userSongs.reduce((acc, s) => acc + (s.likes || 0), 0);
        const songViews = userSongs.reduce((acc, s) => acc + (s.views || 0), 0);

        const memeLikes = userMemes.reduce((acc, m) => acc + ((m.likes || []).length || 0), 0);
        const memeViews = userMemes.reduce((acc, m) => acc + (m.views || 0), 0);

        // 5. Total Likes received across all published creations
        const totalLikesReceived = storyLikes + songLikes + memeLikes;

        // Total Views
        const totalViews = storyViews + songViews + memeViews;

        // 6. Total Contributions Made by this user
        const contribModelCount = await Contribution.countDocuments({ contributorId: userId });
        const [allStoriesWithUserContrib, allSongsWithUserContrib] = await Promise.all([
            Story.find({
                $or: [
                    { "contributions.authorId": userId },
                    { "contributions.author": user.username },
                    { "contributions.author": user.authorName }
                ]
            }).select("contributions"),
            Song.find({
                $or: [
                    { "contributions.authorId": userId },
                    { "contributions.author": user.username },
                    { "contributions.author": user.authorName }
                ]
            }).select("contributions")
        ]);

        let embeddedStoryContribs = 0;
        let acceptedEmbeddedStoryMade = 0;
        allStoriesWithUserContrib.forEach(s => {
            (s.contributions || []).forEach(c => {
                const isUser = (c.authorId && c.authorId.toString() === userId.toString()) || c.author === user.username || c.author === user.authorName;
                if (isUser) {
                    embeddedStoryContribs++;
                    if (c.accepted || c.status === "accepted") acceptedEmbeddedStoryMade++;
                }
            });
        });

        let embeddedSongContribs = 0;
        let acceptedEmbeddedSongMade = 0;
        allSongsWithUserContrib.forEach(s => {
            (s.contributions || []).forEach(c => {
                const isUser = (c.authorId && c.authorId.toString() === userId.toString()) || c.author === user.username || c.author === user.authorName;
                if (isUser) {
                    embeddedSongContribs++;
                    if (c.accepted || c.status === "accepted") acceptedEmbeddedSongMade++;
                }
            });
        });

        const totalContributionsMade = Math.max(contribModelCount, embeddedStoryContribs + embeddedSongContribs);

        // 7. Total Contributions Accepted:
        // (both accepted contributions they made and contributions accepted on their posts)
        const acceptedModelContribs = await Contribution.countDocuments({
            contributorId: userId,
            $or: [{ status: "accepted" }, { mergedIntoStory: true }]
        });
        const myAcceptedContributions = Math.max(acceptedModelContribs, acceptedEmbeddedStoryMade + acceptedEmbeddedSongMade);

        let acceptedOnMyPosts = 0;
        userStories.forEach(s => {
            (s.contributions || []).forEach(c => {
                if (c.accepted || c.status === "accepted") acceptedOnMyPosts++;
            });
        });
        userSongs.forEach(s => {
            (s.contributions || []).forEach(c => {
                if (c.accepted || c.status === "accepted") acceptedOnMyPosts++;
            });
        });

        const totalContributionsAccepted = myAcceptedContributions + acceptedOnMyPosts;

        // 8. Followers & Following count
        const followModelFollowers = await Follow.countDocuments({ followingId: userId });
        const followModelFollowing = await Follow.countDocuments({ followerId: userId });
        const followersCount = followModelFollowers || (user.followers || []).length || 0;
        const followingCount = followModelFollowing || (user.following || []).length || 0;

        res.status(200).json({
            _id: user._id,
            id: user._id,
            username: user.username,
            email: user.email,
            authorName: user.authorName || user.name || "",
            name: user.authorName || user.name || user.username,
            interests: user.interests || "",
            bio: user.bio || "",
            profilePhoto: user.profilePhoto || user.profileImage || "",
            profileImage: user.profileImage || user.profilePhoto || "",
            avatar: user.profileImage || user.profilePhoto || "",
            createdAt: user.createdAt || user._id.getTimestamp(),
            followersCount,
            followingCount,
            followers: user.followers || [],
            following: user.following || [],
            stats: {
                totalStories,
                totalSongs,
                totalMemes,
                totalPosts,
                totalLikesReceived,
                totalContributionsMade,
                totalContributionsAccepted,
                totalViews,
                followersCount,
                followingCount
            }
        });

    } catch (err) {
        console.error("Error in GET /api/authors/:id:", err);
        res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
});

// GET /api/authors/:id/stories - Get published stories for author with pagination
router.get("/:id/stories", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ success: false, message: "Author not found" });
        }

        const authorMatch = [
            { authorId: user._id },
            { author: user.authorName },
            { author: user.username }
        ];
        const query = { $or: authorMatch, status: { $ne: "draft" } };

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 6;
        const skip = (page - 1) * limit;

        const stories = await Story.find(query)
            .select("title summary coverImage genre likes comments slug author authorId createdAt storyType views contributionStatus allowContributions")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Story.countDocuments(query);

        res.status(200).json({
            stories,
            page,
            pages: Math.ceil(total / limit),
            total
        });

    } catch (err) {
        console.error("Error in GET /api/authors/:id/stories:", err);
        res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
});

// GET /api/authors/:id/songs - Get published songs for author with pagination
router.get("/:id/songs", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ success: false, message: "Author not found" });
        }

        const authorMatch = [
            { authorId: user._id },
            { author: user.authorName },
            { author: user.username }
        ];
        const query = { $or: authorMatch, status: { $ne: "draft" } };

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 6;
        const skip = (page - 1) * limit;

        const songs = await Song.find(query)
            .select("title artistName genre coverImage summary tags author authorId likes comments contributions slug status createdAt views contributionStatus allowContributions")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Song.countDocuments(query);

        res.status(200).json({
            songs,
            page,
            pages: Math.ceil(total / limit),
            total
        });

    } catch (err) {
        console.error("Error in GET /api/authors/:id/songs:", err);
        res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
});

// GET /api/authors/:id/memes - Get published memes for author with pagination
router.get("/:id/memes", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ success: false, message: "Author not found" });
        }

        const query = {
            $or: [
                { author: user._id },
                { authorName: user.authorName },
                { authorName: user.username }
            ]
        };

        const page = parseInt(req.query.page) || 1;
        const limit = parseInt(req.query.limit) || 6;
        const skip = (page - 1) * limit;

        const memes = await Meme.find(query)
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName bio")
            .sort({ createdAt: -1 })
            .skip(skip)
            .limit(limit);

        const total = await Meme.countDocuments(query);

        res.status(200).json({
            memes,
            page,
            pages: Math.ceil(total / limit),
            total
        });

    } catch (err) {
        console.error("Error in GET /api/authors/:id/memes:", err);
        res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
});

// POST /api/authors/:id/follow - Follow an author (authenticated)
router.post("/:id/follow", authMiddleware, async (req, res) => {
    try {
        const followerId = req.user.id;
        let followingId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(followingId)) {
            const user = await User.findOne({ username: followingId });
            if (!user) {
                return res.status(404).json({ success: false, message: "Author not found" });
            }
            followingId = user._id.toString();
        }

        if (followerId === followingId) {
            return res.status(400).json({ success: false, message: "You cannot follow yourself" });
        }

        // Validate target author exists
        const targetUser = await User.findById(followingId);
        const followerUser = await User.findById(followerId);

        if (!targetUser || !followerUser) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Check duplicate follows in Follow model
        const existingFollow = await Follow.findOne({ followerId, followingId });
        if (existingFollow) {
            return res.status(400).json({ success: false, message: "You are already following this author" });
        }

        // Create new follow document
        const followDoc = new Follow({ followerId, followingId });
        await followDoc.save();

        if (followerUser.following.includes(followingId)) {
            return res.status(400).json({ success: false, message: "You are already following this author" });
        }

        // Add to target's followers list
        targetUser.followers.push(followerId);
        targetUser.followersCount = targetUser.followers.length;
        await targetUser.save();

        // Add to follower's following list
        followerUser.following.push(followingId);
        followerUser.followingCount = followerUser.following.length;
        await followerUser.save();

        // Save follow notification
        const notification = new Notification({
            recipient: followingId,
            sender: followerId,
            type: "follow",
            message: `${followerUser.username} started following you.`
        });
        await notification.save();

        res.status(200).json({ success: true, message: "Followed author successfully" });

    } catch (err) {
        console.error("Error in POST /api/authors/:id/follow:", err);
        res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
});

// DELETE /api/authors/:id/follow - Unfollow an author (authenticated)
router.delete("/:id/follow", authMiddleware, async (req, res) => {
    try {
        const followerId = req.user.id;
        let followingId = req.params.id;

        if (!mongoose.Types.ObjectId.isValid(followingId)) {
            const user = await User.findOne({ username: followingId });
            if (!user) {
                return res.status(404).json({ success: false, message: "Author not found" });
            }
            followingId = user._id.toString();
        }

        const targetUser = await User.findById(followingId);
        const followerUser = await User.findById(followerId);

        if (!targetUser || !followerUser) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Delete Follow document
        const deletedFollow = await Follow.findOneAndDelete({ followerId, followingId });
        if (!deletedFollow) {
            return res.status(400).json({ success: false, message: "You are not following this author" });
        }

        if (!followerUser.following.includes(followingId)) {
            return res.status(400).json({ success: false, message: "You do not follow this author" });
        }

        targetUser.followers = targetUser.followers.filter(id => id.toString() !== followerId);
        targetUser.followersCount = targetUser.followers.length;
        await targetUser.save();

        followerUser.following = followerUser.following.filter(id => id.toString() !== followingId);
        followerUser.followingCount = followerUser.following.length;
        await followerUser.save();

        res.status(200).json({ success: true, message: "Unfollowed author successfully" });

    } catch (err) {
        console.error("Error in DELETE /api/authors/:id/follow:", err);
        res.status(500).json({ success: false, message: "Internal server error", error: err.message });
    }
});

export default router;
