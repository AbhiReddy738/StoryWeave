import mongoose from "mongoose";

const contributionSchema = new mongoose.Schema({
    contentType: {
        type: String,
        enum: ["story", "song", "meme"],
        default: "story"
    },
    storyId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Story"
    },
    memeId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Meme"
    },
    songId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "Song"
    },
    contributorId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: "user",
        required: true
    },
    contributorName: {
        type: String,
        required: true
    },
    contributorProfileImage: {
        type: String,
        default: ""
    },
    contributedText: {
        type: String,
        required: true
    },
    status: {
        type: String,
        enum: ["pending", "accepted", "rejected"],
        default: "pending"
    },
    mergedIntoStory: {
        type: Boolean,
        default: false
    }
}, {
    timestamps: true
});

const Contribution = mongoose.model("Contribution", contributionSchema);

export default Contribution;
