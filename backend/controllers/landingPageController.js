import LandingPage from "../models/landingPageModel.js";
import { deleteS3Asset } from '../utils/s3Helper.js';

const getOrCreateLandingPage = async () => {
    let page = await LandingPage.findOne();
    if (!page) {
        page = await LandingPage.create({});
    }
    return page;
};

export const getLandingPage = async (req, res) => {
    try {
        const page = await getOrCreateLandingPage();
        res.status(200).json(page);
    } catch (error) {
        res.status(500).json({ message: "Error fetching landing page data", error });
    }
};

export const updateLandingPage = async (req, res) => {
    try {
        let updateData = req.body;

        if (req.headers["content-type"]?.includes("multipart/form-data") && req.body.data) {
            try {
                updateData = JSON.parse(req.body.data);
            } catch (error) {
                return res.status(400).json({ message: "Invalid JSON data", error: error.toString() });
            }
        }

        const page = await getOrCreateLandingPage();
        const modaIntroSection = updateData.modaIntroSection || {};

        page.modaIntroSection = {
            ...page.modaIntroSection?.toObject?.(),
            ...modaIntroSection,
        };

        if (modaIntroSection.removeImage && page.modaIntroSection?.image?.publicId) {
            try {
                await deleteS3Asset(page.modaIntroSection.image.publicId);
            } catch (error) {
                console.error("Failed to delete landing intro image:", error);
            }

            page.modaIntroSection.image = { url: "", publicId: "" };
        }

        if (modaIntroSection.removeImage) {
            page.modaIntroSection.useDefaultImage = false;
        }

        if (req.files?.modaIntroImage?.[0]) {
            const uploadedImage = req.files.modaIntroImage[0];

            if (page.modaIntroSection?.image?.publicId) {
                try {
                    await deleteS3Asset(page.modaIntroSection.image.publicId);
                } catch (error) {
                    console.error("Failed to replace landing intro image:", error);
                }
            }

            page.modaIntroSection.image = {
                url: uploadedImage.location,
                publicId: uploadedImage.key,
            };
            page.modaIntroSection.useDefaultImage = false;
        }

        const savedPage = await page.save();
        res.status(200).json({ message: "Landing page updated successfully", page: savedPage });
    } catch (error) {
        console.error("Error updating landing page:", error);
        res.status(500).json({ message: "Error updating landing page", error: error.toString() });
    }
};

// Normalises an admin-entered link: empty stays empty, a missing protocol
// gets https://, and anything other than http(s) is rejected (returns null).
const normalizeLink = (value) => {
    const raw = typeof value === "string" ? value.trim() : "";
    if (!raw) return "";
    const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    try {
        const parsed = new URL(withProtocol);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
        return parsed.toString();
    } catch {
        return null;
    }
};

// ---------------------------------------------------------------------------
// Charity logos ("CHARITIES WE SUPPORT" section)
// These handlers only touch charitiesSection.logos; the rest of the landing
// page document is left untouched.
// ---------------------------------------------------------------------------

export const addCharityLogos = async (req, res) => {
    try {
        const files = req.files || [];
        if (files.length === 0) {
            return res.status(400).json({ message: "Please upload at least one image" });
        }

        // Optional links, sent as a JSON array in the same order as the files
        let links = [];
        if (req.body?.links) {
            try {
                const parsed = JSON.parse(req.body.links);
                if (Array.isArray(parsed)) links = parsed;
            } catch {
                links = [];
            }
        }

        const page = await getOrCreateLandingPage();
        const newLogos = files.map((file, index) => ({
            url: file.location,
            publicId: file.key,
            name: (file.originalname || "").replace(/\.[^/.]+$/, ""),
            link: normalizeLink(links[index]) || "",
        }));

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $push: { "charitiesSection.logos": { $each: newLogos } } },
            { new: true }
        );

        res.status(200).json({ message: "Charity logos added successfully", page: updatedPage });
    } catch (error) {
        console.error("Error adding charity logos:", error);
        res.status(500).json({ message: "Error adding charity logos", error: error.toString() });
    }
};

export const updateCharityLogoLink = async (req, res) => {
    try {
        const { logoId } = req.params;
        const link = normalizeLink(req.body?.link);

        if (link === null) {
            return res.status(400).json({ message: "Please enter a valid http(s) link" });
        }

        const page = await getOrCreateLandingPage();
        const updatedPage = await LandingPage.findOneAndUpdate(
            { _id: page._id, "charitiesSection.logos._id": logoId },
            { $set: { "charitiesSection.logos.$.link": link } },
            { new: true }
        );

        if (!updatedPage) {
            return res.status(404).json({ message: "Logo not found" });
        }

        res.status(200).json({ message: "Charity logo link updated successfully", page: updatedPage });
    } catch (error) {
        console.error("Error updating charity logo link:", error);
        res.status(500).json({ message: "Error updating charity logo link", error: error.toString() });
    }
};

export const deleteCharityLogo = async (req, res) => {
    try {
        const { logoId } = req.params;
        const page = await getOrCreateLandingPage();
        const logo = page.charitiesSection?.logos?.find((item) => item._id.toString() === logoId);

        if (!logo) {
            return res.status(404).json({ message: "Logo not found" });
        }

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $pull: { "charitiesSection.logos": { _id: logo._id } } },
            { new: true }
        );

        if (logo.publicId) {
            try {
                await deleteS3Asset(logo.publicId);
            } catch (error) {
                console.error("Failed to delete charity logo from storage:", error);
            }
        }

        res.status(200).json({ message: "Charity logo deleted successfully", page: updatedPage });
    } catch (error) {
        console.error("Error deleting charity logo:", error);
        res.status(500).json({ message: "Error deleting charity logo", error: error.toString() });
    }
};
