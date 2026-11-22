import mongoose from "mongoose";

const memeSchema = new mongoose.Schema({
    title: {
        type: String,
        default: "Untitled Meme",
        trim: true
    },
    description: {
        type: String,
        trim: true,
        default: ""
    },
    imageUrl: {
        type: String,
        required: true
    },
    imagePublicId: {
        type: String,
        default: ""
    },
    author: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
        required: true
    },
    authorName: {
        type: String,
        default: ""
    },
    likes: [
        {
            type: mongoose.Schema.Types.ObjectId,
            ref: "user"
        }
    ],
    views: {
        type: Number,
        default: 0
    },
    allowContributions: {
        type: Boolean,
        default: true
    },
    contributionStatus: {
        type: String,
        enum: ['active', 'ended'],
        default: 'active'
    },
    comments: [
        {
            user: {
                type: mongoose.Schema.Types.ObjectId,
                ref: "user",
                required: true
            },
            text: {
                type: String,
                required: true,
                trim: true
            },
            createdAt: {
                type: Date,
                default: Date.now
            }
        }
    ]
}, {
    timestamps: true
});

const Meme = mongoose.model("Meme", memeSchema);

export default Meme;
