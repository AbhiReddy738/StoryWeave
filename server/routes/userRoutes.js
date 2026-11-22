import express from "express";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";
import multer from "multer";
import path from "path";
import User from "../models/user.js";
import Story from "../models/Story.js";
import Song from "../models/Song.js";
import Meme from "../models/Meme.js";
import Follow from "../models/Follow.js";
import Notification from "../models/Notification.js";
import Contribution from "../models/Contribution.js";
import authMiddleware from "../middleware/authMiddleware.js";

const router = express.Router();

import cloudinary from "../config/cloudinary.js";

const storage = multer.memoryStorage();
const upload = multer({
    storage: storage,
    limits: { fileSize: 5 * 1024 * 1024 }, // 5MB limit
    fileFilter: (req, file, cb) => {
        const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp"];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only .jpg, .jpeg, .png, and .webp formats are allowed"), false);
        }
    }
});

// Helper: upload a buffer to Cloudinary and return the secure URL
const uploadToCloudinary = (buffer, folder) => {
    return new Promise((resolve, reject) => {
        const stream = cloudinary.uploader.upload_stream(
            { folder, resource_type: "image" },
            (error, result) => {
                if (error) return reject(error);
                resolve(result.secure_url);
            }
        );
        stream.end(buffer);
    });
};

// GET user profile
router.get("/:id", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        res.status(200).json({
            _id: user._id,
            id: user._id,
            username: user.username,
            email: user.email,
            authorName: user.authorName || "",
            name: user.authorName || user.username || "",
            interests: user.interests || "",
            bio: user.bio || "",
            profileImage: user.profileImage || user.profilePhoto || "",
            profilePhoto: user.profilePhoto || user.profileImage || "",
            avatar: user.profileImage || user.profilePhoto || "",
            followersCount: user.followersCount || user.followers?.length || 0,
            followingCount: user.followingCount || user.following?.length || 0,
            followers: user.followers || [],
            following: user.following || [],
            savedMemes: user.savedMemes || [],
            createdAt: user.createdAt || user._id.getTimestamp()
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PUT update user profile
router.put("/update/:id", authMiddleware, async (req, res) => {
    try {
        if (req.params.id.toString() !== req.user.id.toString()) {
            return res.status(403).json({ message: "Forbidden: You are not authorized to update this profile" });
        }
        const { username, authorName, interests, bio, profileImage, profilePhoto } = req.body;
        const user = await User.findById(req.params.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.username = username !== undefined ? username : user.username;
        user.authorName = authorName !== undefined ? authorName : user.authorName;
        user.interests = interests !== undefined ? interests : user.interests;
        user.bio = bio !== undefined ? bio : user.bio;
        const newPhoto = profileImage || profilePhoto || req.body.avatar;
        if (newPhoto !== undefined) {
            user.profileImage = newPhoto;
            user.profilePhoto = newPhoto;
            user.avatar = newPhoto;
        }

        await user.save();

        res.status(200).json({
            message: "Profile Updated Successfully",
            user: {
                _id: user._id,
                id: user._id,
                username: user.username,
                email: user.email,
                authorName: user.authorName,
                name: user.authorName || user.username,
                interests: user.interests,
                bio: user.bio,
                profileImage: user.profileImage,
                profilePhoto: user.profilePhoto,
                avatar: user.profileImage
            }
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST upload profile photo
router.post("/upload", authMiddleware, (req, res, next) => {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
        return res.status(400).json({
            success: false,
            message: "Cloudinary credentials missing"
        });
    }
    const uploadSingle = upload.single("profileImage");
    uploadSingle(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({ success: false, message: "Image exceeds 5MB" });
            }
            return res.status(400).json({ success: false, message: err.message });
        } else if (err) {
            let errMsg = err.message;
            if (errMsg.includes("format") || errMsg.includes("allowed")) {
                errMsg = "Invalid image type";
            } else if (errMsg.includes("cloud_name") || errMsg.includes("disabled")) {
                errMsg = "Cloudinary connection failed";
            } else {
                errMsg = "Image upload failed";
            }
            return res.status(400).json({ success: false, message: errMsg });
        }
        
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No image file provided" });
        }
        next();
    });
}, async (req, res) => {
    try {
        console.log(`[DEBUG - SERVER] User profile upload file:`, req.file);
        const url = await uploadToCloudinary(req.file.buffer, "storyweave/profiles");
        console.log(`[DEBUG - SERVER] User profile uploaded successfully. URL: ${url}`);
        
        // Auto-save photo to user document in MongoDB
        const user = await User.findById(req.user.id);
        if (user) {
            user.profileImage = url;
            user.profilePhoto = url;
            user.avatar = url;
            await user.save();
        }

        res.status(200).json({ 
            url, 
            imageUrl: url, 
            profileImage: url, 
            profilePhoto: url,
            user: user ? {
                _id: user._id,
                id: user._id,
                username: user.username,
                email: user.email,
                profileImage: user.profileImage,
                profilePhoto: user.profilePhoto,
                avatar: user.profileImage
            } : null
        });
    } catch (err) {
        console.error(`[DEBUG - SERVER] User profile upload error:`, err);
        res.status(500).json({ message: "Image upload failed", error: err.message });
    }
});

// GET stories by user ID
router.get("/posts/:userId", async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        
        // Find stories where authorId matches userId OR author matches the user's authorName or username (backward compatibility)
        const stories = await Story.find({
            $or: [
                { authorId: user._id },
                { author: user.authorName },
                { author: user.username }
            ]
        }).select("title summary coverImage genre likes comments slug author authorId createdAt storyType contributionStatus allowContributions");
        
        res.status(200).json(stories);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET songs by user ID
router.get("/songs/:userId", async (req, res) => {
    try {
        const user = await User.findById(req.params.userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        
        // Find songs where authorId matches userId OR author matches the user's authorName or username (backward compatibility)
        const songs = await Song.find({
            $or: [
                { authorId: user._id },
                { author: user.authorName },
                { author: user.username }
            ]
        })
        .select("title artistName genre coverImage summary tags author authorId likes comments contributions slug status createdAt contributionStatus allowContributions")
        .sort({ createdAt: -1 });
        
        res.status(200).json(songs);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET memes by user ID
router.get("/memes/:userId", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.userId)) {
            user = await User.findById(req.params.userId);
        } else {
            user = await User.findOne({ username: req.params.userId });
        }
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        const memes = await Meme.find({ author: user._id })
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
            .sort({ createdAt: -1 });
        res.status(200).json(memes || []);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET saved memes for user
router.get("/saved-memes/:userId", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.params.userId).populate({
            path: "savedMemes",
            populate: { path: "author", select: "name username accountName avatar profilePhoto profileImage authorName" }
        });
        if (!user) return res.status(404).json({ message: "User not found" });
        res.status(200).json(user.savedMemes || []);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET author profile (by ID or username)
const getPublicUserProfileHandler = async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Increment profile views if visitor is not profile owner or anonymous
        const authHeader = req.headers.authorization;
        let visitorId = null;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            try {
                const token = authHeader.split(" ")[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || "storyweave_secret_key_123");
                visitorId = decoded.id;
            } catch (e) {
                // Invalid token, ignore
            }
        }

        if (!visitorId || visitorId !== user._id.toString()) {
            user.totalProfileViews = (user.totalProfileViews || 0) + 1;
            user.profileViews = (user.profileViews || 0) + 1;
            await user.save();
        }

        const userId = user._id;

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

        // Calculate dynamic stats
        const totalStories = await Story.countDocuments(storyQuery);
        const totalSongs = await Song.countDocuments(songQuery);
        const totalMemes = await Meme.countDocuments(memeQuery);
        const totalPosts = totalStories + totalSongs + totalMemes;

        const [userStories, userSongs, userMemes] = await Promise.all([
            Story.find(storyQuery).select("likes views contributions genre tags"),
            Song.find(songQuery).select("likes views contributions tags"),
            Meme.find(memeQuery).select("likes views")
        ]);

        const totalStoryLikes = userStories.reduce((sum, s) => sum + (s.likes || 0), 0);
        const storyViews = userStories.reduce((sum, s) => sum + (s.views || 0), 0);

        const totalSongLikes = userSongs.reduce((sum, s) => sum + (s.likes || 0), 0);
        const songViews = userSongs.reduce((sum, s) => sum + (s.views || 0), 0);

        const totalMemeLikes = userMemes.reduce((sum, m) => sum + ((m.likes || []).length || 0), 0);
        const memeViews = userMemes.reduce((sum, m) => sum + (m.views || 0), 0);

        const totalLikesReceived = totalStoryLikes + totalSongLikes + totalMemeLikes;
        const totalViews = storyViews + songViews + memeViews;

        // Contributions Made by this user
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

        // Contributions Accepted:
        // (both accepted contributions made by user and contributions accepted on their posts)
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

        // Followers & Following count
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
            followers: user.followers || [],
            following: user.following || [],
            followersCount,
            followingCount,
            totalProfileViews: user.totalProfileViews || 0,
            profileViews: user.profileViews || user.totalProfileViews || 0,
            createdAt: user.createdAt || user._id.getTimestamp(),
            stats: {
                totalStories,
                totalSongs,
                totalMemes,
                totalPosts,
                totalStoryLikes,
                totalSongLikes,
                totalMemeLikes,
                totalLikesReceived,
                totalContributionsMade,
                totalContributionsAccepted,
                totalContributions: totalContributionsMade,
                totalViews,
                followersCount,
                followingCount
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
};

router.get("/profile/:id", getPublicUserProfileHandler);
router.get("/public/:id", getPublicUserProfileHandler);

// GET user stories (by user ID or username)
router.get("/stories/:id", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const stories = await Story.find({
            $or: [
                { authorId: user._id },
                { author: user.authorName },
                { author: user.username }
            ],
            status: "published"
        })
            .select("title summary coverImage genre likes comments slug author authorId createdAt storyType")
            .sort({ createdAt: -1 });
        res.status(200).json(stories);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET user songs (by user ID or username)
router.get("/songs/:id", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const songs = await Song.find({
            $or: [
                { authorId: user._id },
                { author: user.authorName },
                { author: user.username }
            ],
            status: "published"
        })
            .select("title artistName genre coverImage summary tags author authorId likes comments contributions slug status createdAt contributionStatus allowContributions")
            .sort({ createdAt: -1 });
        res.status(200).json(songs);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET memes by user ID
router.get("/memes/:userId", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.userId)) {
            user = await User.findById(req.params.userId);
        } else {
            user = await User.findOne({ username: req.params.userId });
        }
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        const memes = await Meme.find({ author: user._id })
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
            .sort({ createdAt: -1 });
        res.status(200).json(memes || []);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET saved memes for user
router.get("/saved-memes/:userId", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.params.userId).populate({
            path: "savedMemes",
            populate: { path: "author", select: "name username accountName avatar profilePhoto profileImage authorName" }
        });
        if (!user) return res.status(404).json({ message: "User not found" });
        res.status(200).json(user.savedMemes || []);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET user contributions (by user ID or username)
router.get("/contributions/:id", async (req, res) => {
    try {
        let user;
        if (mongoose.Types.ObjectId.isValid(req.params.id)) {
            user = await User.findById(req.params.id);
        } else {
            user = await User.findOne({ username: req.params.id });
        }

        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const userContribs = [];
        const seenIds = new Set();
        
        // 1. Fetch from Contribution model
        const modelContribs = await Contribution.find({ contributorId: user._id })
            .populate("storyId", "title slug")
            .populate("songId", "title slug")
            .populate("memeId", "title");

        modelContribs.forEach(mc => {
            const idStr = mc._id.toString();
            if (!seenIds.has(idStr)) {
                seenIds.add(idStr);
                const pTitle = mc.storyId?.title || mc.songId?.title || mc.memeId?.title || 
                    (mc.contentType === "song" ? "Song Continuation" : mc.contentType === "meme" ? "Meme Caption" : "Story Continuation");
                const pSlug = mc.storyId?.slug || mc.songId?.slug || mc.storyId?._id || mc.songId?._id || mc.memeId?._id;
                userContribs.push({
                    _id: mc._id,
                    type: mc.contentType || "story",
                    parentTitle: pTitle,
                    parentId: mc.storyId?._id || mc.songId?._id || mc.memeId?._id,
                    parentSlug: pSlug,
                    text: mc.contributedText,
                    status: mc.status || "pending",
                    accepted: mc.status === "accepted" || mc.mergedIntoStory,
                    upvotes: 0,
                    createdAt: mc.createdAt
                });
            }
        });

        // 2. Stories embedded contributions
        const stories = await Story.find({
            $or: [
                { "contributions.authorId": user._id },
                { "contributions.author": user.username },
                { "contributions.author": user.authorName }
            ]
        });
        stories.forEach(s => {
            (s.contributions || []).forEach(c => {
                const isUser = (c.authorId && c.authorId.toString() === user._id.toString()) || c.author === user.username || c.author === user.authorName;
                const cidStr = c._id ? c._id.toString() : null;
                if (isUser && (!cidStr || !seenIds.has(cidStr))) {
                    if (cidStr) seenIds.add(cidStr);
                    userContribs.push({
                        _id: c._id,
                        type: "story",
                        parentTitle: s.title,
                        parentId: s._id,
                        parentSlug: s.slug || s._id,
                        text: c.text,
                        status: c.status || (c.accepted ? "accepted" : "pending"),
                        accepted: c.accepted || c.status === "accepted",
                        upvotes: c.upvotes || 0,
                        createdAt: c.createdAt
                    });
                }
            });
        });

        // 3. Songs embedded contributions
        const songs = await Song.find({
            $or: [
                { "contributions.authorId": user._id },
                { "contributions.author": user.username },
                { "contributions.author": user.authorName }
            ]
        });
        songs.forEach(s => {
            (s.contributions || []).forEach(c => {
                const isUser = (c.authorId && c.authorId.toString() === user._id.toString()) || c.author === user.username || c.author === user.authorName;
                const cidStr = c._id ? c._id.toString() : null;
                if (isUser && (!cidStr || !seenIds.has(cidStr))) {
                    if (cidStr) seenIds.add(cidStr);
                    userContribs.push({
                        _id: c._id,
                        type: "song",
                        parentTitle: s.title,
                        parentId: s._id,
                        parentSlug: s.slug || s._id,
                        text: c.text,
                        status: c.status || (c.accepted ? "accepted" : "pending"),
                        accepted: c.accepted || c.status === "accepted",
                        upvotes: c.upvotes || 0,
                        createdAt: c.createdAt
                    });
                }
            });
        });

        userContribs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        res.status(200).json(userContribs);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// POST follow a user
router.post("/follow/:authorId", authMiddleware, async (req, res) => {
    try {
        const followerId = req.user.id;
        const targetId = req.params.authorId;

        if (followerId === targetId) {
            return res.status(400).json({ success: false, message: "You cannot follow yourself" });
        }

        const targetUser = await User.findById(targetId);
        const followerUser = await User.findById(followerId);

        if (!targetUser || !followerUser) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Maintain Follow document
        const existingFollow = await Follow.findOne({ followerId, followingId: targetId });
        if (!existingFollow) {
            const followDoc = new Follow({ followerId, followingId: targetId });
            await followDoc.save();
        }

        if (followerUser.following.includes(targetId)) {
            return res.status(400).json({ success: false, message: "You are already following this author" });
        }

        // Add to target's followers list
        targetUser.followers.push(followerId);
        targetUser.followersCount = targetUser.followers.length;
        await targetUser.save();

        // Add to follower's following list
        followerUser.following.push(targetId);
        followerUser.followingCount = followerUser.following.length;
        await followerUser.save();

        // Create notification
        const notification = new Notification({
            recipient: targetId,
            sender: followerId,
            type: "follow",
            message: `${followerUser.username} started following you.`
        });
        await notification.save();

        res.status(200).json({
            success: true,
            message: "Author followed successfully"
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST unfollow a user
router.post("/unfollow/:authorId", authMiddleware, async (req, res) => {
    try {
        const followerId = req.user.id;
        const targetId = req.params.authorId;

        const targetUser = await User.findById(targetId);
        const followerUser = await User.findById(followerId);

        if (!targetUser || !followerUser) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Maintain Follow document
        await Follow.findOneAndDelete({ followerId, followingId: targetId });

        if (!followerUser.following.includes(targetId)) {
            return res.status(400).json({ success: false, message: "You do not follow this author" });
        }

        targetUser.followers = targetUser.followers.filter(id => id.toString() !== followerId);
        targetUser.followersCount = targetUser.followers.length;
        await targetUser.save();

        followerUser.following = followerUser.following.filter(id => id.toString() !== targetId);
        followerUser.followingCount = followerUser.following.length;
        await followerUser.save();

        res.status(200).json({
            success: true,
            message: "Author unfollowed successfully"
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET follow status
router.get("/follow-status/:authorId", authMiddleware, async (req, res) => {
    try {
        const userId = req.user.id;
        const targetId = req.params.authorId;
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        const isFollowing = user.following.some(id => id.toString() === targetId);
        res.status(200).json({ isFollowing });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET followers list handler
const getFollowersHandler = async (req, res) => {
    try {
        const id = req.params.id;
        if (!id || id === "undefined" || !mongoose.Types.ObjectId.isValid(id)) {
            return res.status(200).json([]);
        }
        const user = await User.findById(id).populate("followers", "username name authorName bio profilePhoto profileImage avatar followers");
        if (!user) {
            return res.status(200).json([]);
        }
        const list = (user.followers || []).filter(Boolean);
        res.status(200).json(list);
    } catch (err) {
        console.error("Error fetching followers:", err);
        res.status(200).json([]);
    }
};

router.get("/followers/:id", getFollowersHandler);
router.get("/:id/followers", getFollowersHandler);

// GET following list handler
const getFollowingHandler = async (req, res) => {
    try {
        const id = req.params.id;
        if (!id || id === "undefined" || !mongoose.Types.ObjectId.isValid(id)) {
            return res.status(200).json([]);
        }
        const user = await User.findById(id).populate("following", "username name authorName bio profilePhoto profileImage avatar followers");
        if (!user) {
            return res.status(200).json([]);
        }
        const list = (user.following || []).filter(Boolean);
        res.status(200).json(list);
    } catch (err) {
        console.error("Error fetching following:", err);
        res.status(200).json([]);
    }
};

router.get("/following/:id", getFollowingHandler);
router.get("/:id/following", getFollowingHandler);

// GET following feed (stories and songs of followed authors)
router.get("/following-feed", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }
        const followingIds = user.following || [];
        
        const stories = await Story.find({
            authorId: { $in: followingIds },
            status: "published"
        })
        .select("title summary coverImage genre likes comments slug author authorId createdAt storyType")
        .sort({ createdAt: -1 });

        const songs = await Song.find({
            authorId: { $in: followingIds },
            status: "published"
        })
        .select("title artistName genre coverImage summary tags author authorId likes comments contributions slug status createdAt contributionStatus allowContributions")
        .sort({ createdAt: -1 });

        const memes = await Meme.find({
            author: { $in: followingIds }
        })
        .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
        .sort({ createdAt: -1 });

        res.status(200).json({ stories: stories || [], songs: songs || [], memes: memes || [] });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// GET recommended authors
router.get("/recommended-authors", async (req, res) => {
    try {
        const authHeader = req.headers.authorization;
        let callerId = null;
        let callerUser = null;
        if (authHeader && authHeader.startsWith("Bearer ")) {
            try {
                const token = authHeader.split(" ")[1];
                const decoded = jwt.verify(token, process.env.JWT_SECRET || "storyweave_secret_key_123");
                callerId = decoded.id;
                callerUser = await User.findById(callerId);
            } catch (e) {
                // Ignore
            }
        }

        const excludeIds = callerId ? [callerId, ...(callerUser.following || [])] : [];

        const suggestions = await User.find({
            _id: { $nin: excludeIds }
        })
        .sort({ followersCount: -1, totalProfileViews: -1 })
        .limit(5)
        .select("username bio profilePhoto profileImage followers");

        res.status(200).json(suggestions);
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PUT update profile (including bio)
router.put("/update-profile", authMiddleware, async (req, res) => {
    try {
        const { bio, profilePhoto } = req.body;
        if (bio && bio.length > 500) {
            return res.status(400).json({ message: "Bio cannot exceed 500 characters" });
        }

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        if (bio !== undefined) {
            user.bio = bio;
        }
        if (profilePhoto !== undefined) {
            user.profilePhoto = profilePhoto;
            user.profileImage = profilePhoto; // sync for backwards compatibility
        }

        await user.save();

        res.status(200).json({
            message: "Profile updated successfully",
            user: {
                _id: user._id,
                username: user.username,
                email: user.email,
                bio: user.bio,
                profilePhoto: user.profilePhoto,
                profileImage: user.profileImage
            }
        });
    } catch (err) {
        res.status(500).json({ message: err.message });
    }
});

// PUT upload profile photo
router.put("/upload-photo", authMiddleware, (req, res, next) => {
    if (!process.env.CLOUDINARY_CLOUD_NAME || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
        return res.status(400).json({
            success: false,
            message: "Cloudinary credentials missing"
        });
    }
    const uploadSingle = upload.single("profilePhoto");
    uploadSingle(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({ success: false, message: "Image exceeds 5MB" });
            }
            return res.status(400).json({ success: false, message: err.message });
        } else if (err) {
            return res.status(400).json({ success: false, message: err.message });
        }
        
        if (!req.file) {
            return res.status(400).json({ success: false, message: "No image file provided" });
        }
        next();
    });
}, async (req, res) => {
    try {
        console.log(`[DEBUG - SERVER] User profile photo upload file:`, req.file);
        const url = await uploadToCloudinary(req.file.buffer, "storyweave/profiles");
        console.log(`[DEBUG - SERVER] User profile photo uploaded successfully. URL: ${url}`);
        
        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        user.profilePhoto = url;
        user.profileImage = url; // sync
        await user.save();

        res.status(200).json({
            url,
            message: "Photo uploaded successfully",
            user: {
                _id: user._id,
                username: user.username,
                email: user.email,
                bio: user.bio,
                profilePhoto: user.profilePhoto,
                profileImage: user.profileImage
            }
        });
    } catch (err) {
        console.error(`[DEBUG - SERVER] User profile upload error:`, err);
        res.status(500).json({ message: "Image upload failed", error: err.message });
    }
});

// GET user's story, song, and meme contributions history
router.get("/my-contributions/:userId", async (req, res) => {
    try {
        const { userId } = req.params;
        const user = await User.findById(userId);
        if (!user) {
            return res.status(404).json({ message: "User not found" });
        }

        const myContribs = [];
        
        // Find all stories where contributions contain this contributor's ID or username
        const stories = await Story.find({
            $or: [
                { "contributions.authorId": userId },
                { "contributions.author": user.username }
            ]
        });
        stories.forEach(story => {
            story.contributions.forEach(c => {
                const matchesId = c.authorId && c.authorId.toString() === userId.toString();
                const matchesAuthor = c.author && c.author === user.username;
                if (matchesId || matchesAuthor) {
                    myContribs.push({
                        _id: c._id,
                        type: "story",
                        storyId: story._id,
                        storyTitle: story.title,
                        storySlug: story.slug,
                        text: c.text,
                        upvotes: c.upvotes || 0,
                        accepted: c.accepted || false,
                        status: c.accepted ? "Accepted" : (c.status === "rejected" ? "Rejected" : "Pending"),
                        createdAt: c.createdAt
                    });
                }
            });
        });

        // Find all songs where contributions contain this contributor's ID or username
        const songs = await Song.find({
            $or: [
                { "contributions.authorId": userId },
                { "contributions.author": user.username }
            ]
        });
        songs.forEach(song => {
            song.contributions.forEach(c => {
                const matchesId = c.authorId && c.authorId.toString() === userId.toString();
                const matchesAuthor = c.author && c.author === user.username;
                if (matchesId || matchesAuthor) {
                    myContribs.push({
                        _id: c._id,
                        type: "song",
                        storyId: song._id,
                        storyTitle: song.title,
                        storySlug: song.slug,
                        text: c.text,
                        upvotes: c.upvotes || 0,
                        accepted: c.accepted || false,
                        status: c.accepted ? "Accepted" : (c.status === "rejected" ? "Rejected" : "Pending"),
                        createdAt: c.createdAt
                    });
                }
            });
        });

        // Find all meme contributions
        const memeContribs = await Contribution.find({
            $or: [
                { contributorId: userId },
                { contributorName: user.username }
            ]
        }).populate("memeId");
        
        memeContribs.forEach(c => {
            myContribs.push({
                _id: c._id,
                type: "meme",
                storyId: c.memeId?._id || c.memeId,
                storyTitle: c.memeId?.title || "Untitled Meme",
                storySlug: c.memeId?._id ? `meme-${c.memeId._id}` : (c.memeId || ""),
                memeId: c.memeId?._id || c.memeId,
                text: c.contributedText || "",
                upvotes: 0,
                accepted: c.status === "accepted",
                status: c.status ? (c.status.charAt(0).toUpperCase() + c.status.slice(1)) : "Pending",
                createdAt: c.createdAt
            });
        });
        
        // Sort by newest first
        myContribs.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));
        res.status(200).json(myContribs);
    } catch (err) {
        console.error("Error in GET /my-contributions:", err);
        res.status(500).json({ message: "Internal server error" });
    }
});

// GET user's saved items across stories, songs, and memes
router.get("/saved-all/:userId", async (req, res) => {
    try {
        const { userId } = req.params;
        const user = await User.findById(userId).populate({
            path: "savedMemes",
            populate: { path: "author", select: "name username accountName avatar profilePhoto profileImage authorName" }
        });
        if (!user) return res.status(404).json({ message: "User not found" });

        const [stories, songs] = await Promise.all([
            Story.find({ savedBy: userId }).select("title summary coverImage genre likes comments slug author authorId createdAt storyType contributionStatus allowContributions"),
            Song.find({ savedBy: userId }).select("title artistName genre coverImage summary tags author authorId likes comments contributions slug status createdAt contributionStatus allowContributions")
        ]);

        const savedStories = (stories || []).map(s => ({ ...s.toObject(), type: "story" }));
        const savedSongs = (songs || []).map(s => ({ ...s.toObject(), type: "song" }));
        const savedMemes = (user.savedMemes || []).map(m => ({ ...m.toObject(), type: "meme" }));

        res.status(200).json({
            stories: savedStories,
            songs: savedSongs,
            memes: savedMemes
        });
    } catch (err) {
        console.error("Error fetching saved-all:", err);
        res.status(500).json({ message: err.message });
    }
});

// GET user's liked items across stories, songs, and memes
router.get("/liked-all/:userId", async (req, res) => {
    try {
        const { userId } = req.params;
        const user = await User.findById(userId);
        if (!user) return res.status(404).json({ message: "User not found" });

        const [stories, songs, memes] = await Promise.all([
            Story.find({ likedBy: userId }).select("title summary coverImage genre likes comments slug author authorId createdAt storyType contributionStatus allowContributions"),
            Song.find({ likedBy: userId }).select("title artistName genre coverImage summary tags author authorId likes comments contributions slug status createdAt contributionStatus allowContributions"),
            Meme.find({ likes: userId }).populate("author", "name username accountName avatar profilePhoto profileImage authorName")
        ]);

        const likedStories = (stories || []).map(s => ({ ...s.toObject(), type: "story" }));
        const likedSongs = (songs || []).map(s => ({ ...s.toObject(), type: "song" }));
        const likedMemes = (memes || []).map(m => ({ ...m.toObject(), type: "meme" }));

        res.status(200).json({
            stories: likedStories,
            songs: likedSongs,
            memes: likedMemes
        });
    } catch (err) {
        console.error("Error fetching liked-all:", err);
        res.status(500).json({ message: err.message });
    }
});

// POST /api/user/history — record reading history item (story or song)
router.post("/history", authMiddleware, async (req, res) => {
    try {
        const { contentType, contentId, title, slug, coverImage, genre, author } = req.body;
        if (!contentType || !contentId || !title) {
            return res.status(400).json({ success: false, message: "Missing required history fields" });
        }

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        // Initialize history array if empty
        if (!user.readingHistory) {
            user.readingHistory = [];
        }

        // Remove duplicate entry if exists
        user.readingHistory = user.readingHistory.filter(
            item => item.contentId.toString() !== contentId.toString()
        );

        // Add new entry at beginning
        user.readingHistory.unshift({
            contentType,
            contentId,
            title,
            slug: slug || contentId.toString(),
            coverImage: coverImage || "",
            genre: genre || "",
            author: author || "",
            viewedAt: new Date()
        });

        // Limit maximum 50 items
        if (user.readingHistory.length > 50) {
            user.readingHistory = user.readingHistory.slice(0, 50);
        }

        await user.save();
        res.status(200).json({ success: true, readingHistory: user.readingHistory });
    } catch (err) {
        console.error("Error saving reading history:", err);
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET /api/user/history — fetch current user's reading history
router.get("/history", authMiddleware, async (req, res) => {
    try {
        const user = await User.findById(req.user.id).select("readingHistory");
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }
        res.status(200).json(user.readingHistory || []);
    } catch (err) {
        console.error("Error fetching reading history:", err);
        res.status(500).json({ success: false, message: err.message });
    }
});

export default router;
