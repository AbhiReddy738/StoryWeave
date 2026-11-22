import express from "express";
import mongoose from "mongoose";
import multer from "multer";
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";
import Meme from "../models/Meme.js";
import User from "../models/user.js";
import Contribution from "../models/Contribution.js";
import authMiddleware from "../middleware/authMiddleware.js";
import cloudinary from "../config/cloudinary.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const router = express.Router();

// Multer memory storage
const storage = multer.memoryStorage();
const upload = multer({
    storage,
    limits: { fileSize: 10 * 1024 * 1024 }, // 10MB limit
    fileFilter: (req, file, cb) => {
        const allowedTypes = ["image/jpeg", "image/jpg", "image/png", "image/webp", "image/gif"];
        if (allowedTypes.includes(file.mimetype)) {
            cb(null, true);
        } else {
            cb(new Error("Only JPG, JPEG, PNG, WEBP, and GIF formats are allowed"), false);
        }
    }
});

// Helper: upload buffer to Cloudinary or fallback to local uploads
const uploadMemeImage = async (buffer, originalname = "meme.jpg", mimetype = "image/jpeg") => {
    const hasCloudinary = process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY && process.env.CLOUDINARY_API_SECRET;
    if (hasCloudinary) {
        try {
            return await new Promise((resolve, reject) => {
                const stream = cloudinary.uploader.upload_stream(
                    {
                        folder: "storyweave/memes",
                        resource_type: "image"
                    },
                    (error, result) => {
                        if (error) return reject(error);
                        resolve({
                            url: result.secure_url,
                            publicId: result.public_id
                        });
                    }
                );
                stream.end(buffer);
            });
        } catch (cloudErr) {
            console.warn("[DEBUG - SERVER] Cloudinary upload failed, attempting local fallback:", cloudErr.message);
        }
    }

    // Local file fallback
    const uploadsDir = path.join(__dirname, "..", "uploads");
    if (!fs.existsSync(uploadsDir)) {
        fs.mkdirSync(uploadsDir, { recursive: true });
    }
    const ext = path.extname(originalname) || ".jpg";
    const filename = `meme-${Date.now()}-${Math.round(Math.random() * 1e9)}${ext}`;
    const filePath = path.join(uploadsDir, filename);
    await fs.promises.writeFile(filePath, buffer);
    return {
        url: `/uploads/${filename}`,
        publicId: filename
    };
};

// Middleware to handle multer file upload errors
const uploadMiddleware = (req, res, next) => {
    const uploadSingle = upload.single("image");
    uploadSingle(req, res, (err) => {
        if (err instanceof multer.MulterError) {
            if (err.code === "LIMIT_FILE_SIZE") {
                return res.status(400).json({ success: false, message: "Image exceeds 10MB limit" });
            }
            return res.status(400).json({ success: false, message: err.message });
        } else if (err) {
            return res.status(400).json({ success: false, message: err.message || "Invalid image upload" });
        }
        next();
    });
};

// ── GET /api/memes — List memes with pagination and sorting ───────────────────
router.get("/", async (req, res) => {
    try {
        const page = Math.max(1, parseInt(req.query.page) || 1);
        const limit = Math.max(1, parseInt(req.query.limit) || 20);
        const skip = (page - 1) * limit;
        const sortType = req.query.sort || "latest";
        const search = req.query.search ? req.query.search.trim() : "";

        let filter = {};
        if (search) {
            filter.$or = [
                { title: { $regex: search, $options: "i" } },
                { description: { $regex: search, $options: "i" } }
            ];
        }

        let memesQuery = Meme.find(filter)
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
            .populate("comments.user", "name username accountName avatar profilePhoto profileImage authorName");

        if (sortType === "trending") {
            // Aggregate or sort by likes length + views
            const allMatching = await Meme.find(filter)
                .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
                .populate("comments.user", "name username accountName avatar profilePhoto profileImage authorName");

            allMatching.sort((a, b) => {
                const scoreA = ((a.likes || []).length * 3) + ((a.views || 0) * 1) + (new Date(a.createdAt).getTime() / (1000 * 60 * 60 * 24));
                const scoreB = ((b.likes || []).length * 3) + ((b.views || 0) * 1) + (new Date(b.createdAt).getTime() / (1000 * 60 * 60 * 24));
                return scoreB - scoreA;
            });

            const total = allMatching.length;
            const paginatedMemes = allMatching.slice(skip, skip + limit);

            return res.status(200).json({
                success: true,
                memes: paginatedMemes,
                total,
                page,
                pages: Math.ceil(total / limit)
            });
        }

        // Sort latest (default)
        const total = await Meme.countDocuments(filter);
        const memes = await memesQuery.sort({ createdAt: -1 }).skip(skip).limit(limit);

        res.status(200).json({
            success: true,
            memes,
            total,
            page,
            pages: Math.ceil(total / limit)
        });
    } catch (err) {
        console.error("Error in GET /api/memes:", err);
        res.status(500).json({ success: false, message: "Failed to fetch memes", error: err.message });
    }
});

// GET /api/memes/all — Compatibility helper for feed fetchers
router.get("/all", async (req, res) => {
    try {
        const memes = await Meme.find()
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
            .sort({ createdAt: -1 });
        res.status(200).json(memes);
    } catch (err) {
        console.error("Error in GET /api/memes/all:", err);
        res.status(500).json({ success: false, message: "Failed to fetch all memes", error: err.message });
    }
});

// GET /api/memes/trending — Trending memes endpoint
router.get("/trending", async (req, res) => {
    try {
        const memes = await Meme.find()
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName")
            .populate("comments.user", "name username accountName avatar profilePhoto profileImage authorName");

        memes.sort((a, b) => {
            const scoreA = ((a.likes || []).length * 3) + ((a.views || 0) * 1) + (new Date(a.createdAt).getTime() / (1000 * 60 * 60 * 24));
            const scoreB = ((b.likes || []).length * 3) + ((b.views || 0) * 1) + (new Date(b.createdAt).getTime() / (1000 * 60 * 60 * 24));
            return scoreB - scoreA;
        });

        res.status(200).json(memes);
    } catch (err) {
        console.error("Error in GET /api/memes/trending:", err);
        res.status(500).json({ success: false, message: "Failed to fetch trending memes", error: err.message });
    }
});

// GET /api/memes/saved/:userId — Retrieve user's saved memes
router.get("/saved/:userId", authMiddleware, async (req, res) => {
    try {
        if (req.params.userId !== req.user.id) {
            return res.status(403).json({ success: false, message: "Forbidden: You cannot access saved memes of another user" });
        }
        const user = await User.findById(req.params.userId).populate({
            path: "savedMemes",
            populate: {
                path: "author",
                select: "name username accountName avatar profilePhoto profileImage authorName"
            }
        });
        if (!user) return res.status(404).json({ success: false, message: "User not found" });
        res.status(200).json(user.savedMemes || []);
    } catch (err) {
        console.error("Error in GET /api/memes/saved/:userId:", err);
        res.status(500).json({ success: false, message: "Failed to fetch saved memes", error: err.message });
    }
});

// GET /api/memes/is-saved/:memeId/:userId — Check if a meme is saved
router.get("/is-saved/:memeId/:userId", authMiddleware, async (req, res) => {
    try {
        if (req.params.userId !== req.user.id) {
            return res.status(403).json({ success: false, message: "Forbidden: You cannot access saved state of another user" });
        }
        const user = await User.findById(req.params.userId);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });
        const isSaved = (user.savedMemes || []).some(id => id.toString() === req.params.memeId);
        res.status(200).json({ isSaved });
    } catch (err) {
        console.error("Error in GET /api/memes/is-saved:", err);
        res.status(500).json({ success: false, message: "Failed to check saved state", error: err.message });
    }
});

// ── GET /api/memes/:id — Single meme details ──────────────────────────────────
router.get("/:id", async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID format" });
        }

        const meme = await Meme.findByIdAndUpdate(
            id,
            { $inc: { views: 1 } },
            { returnDocument: 'after' }
        )
        .populate("author", "name username accountName avatar profilePhoto profileImage authorName bio")
        .populate("comments.user", "name username accountName avatar profilePhoto profileImage authorName");

        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        // Fetch contributions associated with this meme
        const contributions = await Contribution.find({ memeId: meme._id })
            .populate("contributorId", "name username accountName avatar profilePhoto profileImage authorName")
            .sort({ createdAt: -1 });

        const memeObj = meme.toObject();
        memeObj.contributions = contributions;
        if (memeObj.author && typeof memeObj.author === 'object') {
            memeObj.authorName = memeObj.author.authorName || memeObj.author.name || memeObj.author.username || memeObj.authorName || "StoryWeaver";
        }

        res.status(200).json(memeObj);
    } catch (err) {
        console.error("Error in GET /api/memes/:id:", err);
        res.status(500).json({ success: false, message: "Failed to fetch meme details", error: err.message });
    }
});

// ── POST /api/memes — Create a new meme (Protected) ───────────────────────────
router.post("/", authMiddleware, uploadMiddleware, async (req, res) => {
    try {
        let imageUrl = req.body.imageUrl || "";
        let imagePublicId = "";

        if (req.file) {
            const uploadRes = await uploadMemeImage(req.file.buffer, req.file.originalname, req.file.mimetype);
            imageUrl = uploadRes.url;
            imagePublicId = uploadRes.publicId;
        }

        if (!imageUrl) {
            return res.status(400).json({ success: false, message: "Meme photo is required" });
        }

        const description = (req.body.description || "").trim();
        let title = (req.body.title || "").trim();
        if (!title) {
            title = description ? description.slice(0, 40) : "Untitled Meme";
        }

        let allowContributions = true;
        if (req.body.allowContributions !== undefined) {
            allowContributions = req.body.allowContributions === true || req.body.allowContributions === "true";
        }

        // Fetch user from DB to verify and get real authorName and avatar
        const authorUser = await User.findById(req.user.id);
        const resolvedAuthorName = authorUser ? (authorUser.authorName || authorUser.name || authorUser.username) : (req.body.authorName || "StoryWeaver");

        const newMeme = new Meme({
            title,
            description,
            imageUrl,
            imagePublicId,
            author: authorUser ? authorUser._id : req.user.id,
            authorName: resolvedAuthorName,
            allowContributions,
            likes: [],
            views: 0,
            comments: []
        });

        await newMeme.save();

        const populatedMeme = await Meme.findById(newMeme._id)
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName bio");

        res.status(201).json({
            success: true,
            message: "Meme created successfully",
            meme: populatedMeme
        });
    } catch (err) {
        console.error("Error in POST /api/memes:", err);
        res.status(500).json({ success: false, message: "Failed to create meme", error: err.message });
    }
});

// ── PUT /api/memes/:id — Update meme (Protected, Author only) ──────────────────
router.put("/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        if (meme.author.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: "Forbidden: You are not authorized to edit this meme" });
        }

        if (req.body.title !== undefined) meme.title = req.body.title.trim() || meme.title;
        if (req.body.description !== undefined) meme.description = req.body.description.trim();
        if (req.body.allowContributions !== undefined) {
            meme.allowContributions = req.body.allowContributions === true || req.body.allowContributions === "true";
        }

        await meme.save();

        const populated = await Meme.findById(meme._id)
            .populate("author", "name username accountName avatar profilePhoto profileImage authorName");

        res.status(200).json({ success: true, message: "Meme updated successfully", meme: populated });
    } catch (err) {
        console.error("Error in PUT /api/memes/:id:", err);
        res.status(500).json({ success: false, message: "Failed to update meme", error: err.message });
    }
});

// ── DELETE /api/memes/:id — Delete meme (Protected, Author only) ──────────────
router.delete("/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        if (meme.author.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: "Forbidden: You are not authorized to delete this meme" });
        }

        // Delete from Cloudinary if publicId exists
        if (meme.imagePublicId && process.env.CLOUDINARY_CLOUD_NAME) {
            try {
                await cloudinary.uploader.destroy(meme.imagePublicId);
            } catch (cloudErr) {
                console.warn("[DEBUG - SERVER] Cloudinary deletion error:", cloudErr.message);
            }
        }

        await Meme.findByIdAndDelete(id);

        // Pull from all users' savedMemes
        await User.updateMany(
            { savedMemes: id },
            { $pull: { savedMemes: id } }
        );

        // Remove associated contributions
        await Contribution.deleteMany({ memeId: id });

        res.status(200).json({ success: true, message: "Meme deleted successfully" });
    } catch (err) {
        console.error("Error in DELETE /api/memes/:id:", err);
        res.status(500).json({ success: false, message: "Failed to delete meme", error: err.message });
    }
});

// ── POST /api/memes/:id/like — Toggle like on meme ─────────────────────────────
router.post("/:id/like", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        const userIdStr = req.user.id;
        const alreadyLiked = (meme.likes || []).some(uid => uid.toString() === userIdStr);

        if (alreadyLiked) {
            meme.likes = meme.likes.filter(uid => uid.toString() !== userIdStr);
        } else {
            meme.likes.push(new mongoose.Types.ObjectId(userIdStr));
        }

        await meme.save();

        res.status(200).json({
            success: true,
            liked: !alreadyLiked,
            message: !alreadyLiked ? "Meme liked successfully" : "Meme unliked successfully",
            likes: meme.likes.length,
            likesCount: meme.likes.length
        });
    } catch (err) {
        console.error("Error in POST /api/memes/:id/like:", err);
        res.status(500).json({ success: false, message: "Failed to toggle like", error: err.message });
    }
});

// PUT /api/memes/like/:id — Compatibility route for like toggle
router.put("/like/:id", authMiddleware, async (req, res) => {
    req.params.id = req.params.id;
    return router.handle({ ...req, method: "POST", url: `/${req.params.id}/like` }, res);
});

// ── POST /api/memes/:id/save — Toggle save/bookmark meme ───────────────────────
router.post("/:id/save", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        const user = await User.findById(req.user.id);
        if (!user) {
            return res.status(404).json({ success: false, message: "User not found" });
        }

        if (!user.savedMemes) user.savedMemes = [];
        const isSaved = user.savedMemes.some(mId => mId.toString() === id);

        if (isSaved) {
            user.savedMemes = user.savedMemes.filter(mId => mId.toString() !== id);
        } else {
            user.savedMemes.push(new mongoose.Types.ObjectId(id));
        }

        await user.save();

        res.status(200).json({
            success: true,
            saved: !isSaved,
            message: !isSaved ? "Meme bookmarked successfully" : "Meme removed from saved"
        });
    } catch (err) {
        console.error("Error in POST /api/memes/:id/save:", err);
        res.status(500).json({ success: false, message: "Failed to toggle save", error: err.message });
    }
});

// POST /api/memes/unsave/:id — Compatibility unsave route
router.post("/unsave/:id", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const user = await User.findById(req.user.id);
        if (!user) return res.status(404).json({ success: false, message: "User not found" });
        user.savedMemes = (user.savedMemes || []).filter(mId => mId.toString() !== id);
        await user.save();
        res.status(200).json({ success: true, saved: false, message: "Meme removed from saved" });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// ── POST /api/memes/:id/comment — Post a comment ──────────────────────────────
router.post("/:id/comment", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const text = (req.body.text || "").trim();

        if (!text) {
            return res.status(400).json({ success: false, message: "Comment text cannot be empty" });
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        const newComment = {
            user: new mongoose.Types.ObjectId(req.user.id),
            text,
            createdAt: new Date()
        };

        meme.comments.push(newComment);
        await meme.save();

        const updatedMeme = await Meme.findById(id)
            .populate("comments.user", "name username accountName avatar profilePhoto profileImage authorName");

        res.status(201).json({
            success: true,
            message: "Comment added",
            comments: updatedMeme.comments
        });
    } catch (err) {
        console.error("Error in POST /api/memes/:id/comment:", err);
        res.status(500).json({ success: false, message: "Failed to post comment", error: err.message });
    }
});

// ── DELETE /api/memes/:id/comment/:commentId — Delete comment ──────────────────
router.delete("/:id/comment/:commentId", authMiddleware, async (req, res) => {
    try {
        const { id, commentId } = req.params;

        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(commentId)) {
            return res.status(400).json({ success: false, message: "Invalid ID format" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        const comment = meme.comments.id(commentId);
        if (!comment) {
            return res.status(404).json({ success: false, message: "Comment not found" });
        }

        // Only comment author or meme author can delete
        const isCommentAuthor = comment.user?.toString() === req.user.id;
        const isMemeAuthor = meme.author?.toString() === req.user.id;

        if (!isCommentAuthor && !isMemeAuthor) {
            return res.status(403).json({ success: false, message: "Forbidden: Not authorized to delete this comment" });
        }

        meme.comments.pull({ _id: commentId });
        await meme.save();

        const updatedMeme = await Meme.findById(id)
            .populate("comments.user", "name username accountName avatar profilePhoto profileImage authorName");

        res.status(200).json({
            success: true,
            message: "Comment deleted",
            comments: updatedMeme.comments
        });
    } catch (err) {
        console.error("Error in DELETE /api/memes/:id/comment/:commentId:", err);
        res.status(500).json({ success: false, message: "Failed to delete comment", error: err.message });
    }
});

// ── PATCH /api/memes/:id/status — Toggle contribution status (author only) ────
router.patch("/:id/status", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        if (meme.author.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: "Forbidden: Only the author can change contribution status" });
        }

        const { contributionStatus } = req.body;
        if (!contributionStatus || !['active', 'ended'].includes(contributionStatus)) {
            return res.status(400).json({ success: false, message: "Invalid status. Must be 'active' or 'ended'" });
        }

        meme.contributionStatus = contributionStatus;
        meme.allowContributions = contributionStatus === 'active';
        await meme.save();

        console.log(`[DEBUG - SERVER] Meme ${meme._id} contribution status changed to: ${contributionStatus}`);
        res.status(200).json({
            success: true,
            contributionStatus: meme.contributionStatus,
            allowContributions: meme.allowContributions
        });
    } catch (err) {
        console.error("Error in PATCH /api/memes/:id/status:", err);
        res.status(500).json({ success: false, message: "Failed to update contribution status", error: err.message });
    }
});

// ── POST /api/memes/:id/contribute — Submit meme contribution ─────────────────
router.post("/:id/contribute", authMiddleware, async (req, res) => {
    try {
        const { id } = req.params;
        const text = (req.body.text || req.body.content || req.body.contributedText || req.body.caption || "").trim();

        if (!text) {
            return res.status(400).json({ success: false, message: "Contribution text/caption is required" });
        }

        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        if (!meme.allowContributions || meme.contributionStatus === 'ended') {
            return res.status(400).json({ success: false, message: "The author has ended contributions for this meme." });
        }

        const contributor = await User.findById(req.user.id);
        if (!contributor) {
            return res.status(404).json({ success: false, message: "Contributor user not found" });
        }

        const contribution = new Contribution({
            contentType: "meme",
            memeId: meme._id,
            contributorId: contributor._id,
            contributorName: contributor.authorName || contributor.username,
            contributorProfileImage: contributor.profilePhoto || contributor.profileImage || "",
            contributedText: text,
            status: "pending"
        });

        await contribution.save();

        const populatedContribution = await Contribution.findById(contribution._id)
            .populate("contributorId", "name username accountName avatar profilePhoto profileImage authorName");

        res.status(201).json({
            success: true,
            message: "Contribution submitted successfully",
            contribution: populatedContribution
        });
    } catch (err) {
        console.error("Error in POST /api/memes/:id/contribute:", err);
        res.status(500).json({ success: false, message: "Failed to submit contribution", error: err.message });
    }
});

// ── PUT /api/memes/:id/contribute/:contributionId — Approve or Reject ─────────
router.put("/:id/contribute/:contributionId", authMiddleware, async (req, res) => {
    try {
        const { id, contributionId } = req.params;
        const { status } = req.body;

        if (!["accepted", "rejected"].includes(status)) {
            return res.status(400).json({ success: false, message: "Status must be 'accepted' or 'rejected'" });
        }

        if (!mongoose.Types.ObjectId.isValid(id) || !mongoose.Types.ObjectId.isValid(contributionId)) {
            return res.status(400).json({ success: false, message: "Invalid ID format" });
        }

        const meme = await Meme.findById(id);
        if (!meme) {
            return res.status(404).json({ success: false, message: "Meme not found" });
        }

        // Only author can approve/reject
        if (meme.author.toString() !== req.user.id) {
            return res.status(403).json({ success: false, message: "Forbidden: Only the meme author can manage contributions" });
        }

        const contribution = await Contribution.findById(contributionId);
        if (!contribution) {
            return res.status(404).json({ success: false, message: "Contribution not found" });
        }

        contribution.status = status;
        await contribution.save();

        const populatedContribution = await Contribution.findById(contributionId)
            .populate("contributorId", "name username accountName avatar profilePhoto profileImage authorName");

        res.status(200).json({
            success: true,
            message: `Contribution ${status}`,
            contribution: populatedContribution
        });
    } catch (err) {
        console.error("Error in PUT /api/memes/:id/contribute/:contributionId:", err);
        res.status(500).json({ success: false, message: "Failed to update contribution status", error: err.message });
    }
});

// ── GET /api/memes/:id/contributions — List contributions for meme ───────────
router.get("/:id/contributions", async (req, res) => {
    try {
        const { id } = req.params;
        if (!mongoose.Types.ObjectId.isValid(id)) {
            return res.status(400).json({ success: false, message: "Invalid meme ID" });
        }

        const contributions = await Contribution.find({ memeId: id })
            .populate("contributorId", "name username accountName avatar profilePhoto profileImage authorName")
            .sort({ createdAt: -1 });

        res.status(200).json(contributions);
    } catch (err) {
        console.error("Error in GET /api/memes/:id/contributions:", err);
        res.status(500).json({ success: false, message: "Failed to fetch contributions", error: err.message });
    }
});

export default router;
