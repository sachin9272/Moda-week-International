import mongoose from "mongoose";
import LandingPage, { DEFAULT_BUSINESS_OPPORTUNITIES } from "../models/landingPageModel.js";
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

// Allows safe internal routes (starting with '/', not '//') and http(s) URLs.
const normalizeNavigationLink = (value) => {
    const raw = typeof value === "string" ? value.trim() : "";
    if (!raw) return "";
    if (raw.startsWith("/") && !raw.startsWith("//")) {
        return raw;
    }
    const withProtocol = /^[a-z][a-z0-9+.-]*:/i.test(raw) ? raw : `https://${raw}`;
    try {
        const parsed = new URL(withProtocol);
        if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
        return parsed.toString();
    } catch {
        return null;
    }
};

const safeDeleteS3 = async (publicId) => {
    if (!publicId) return;
    try {
        await deleteS3Asset(publicId);
    } catch (error) {
        console.error("Failed to delete S3 asset:", publicId, error);
    }
};

const cloneOpportunityItems = (items = []) =>
    items.map((item) => {
        const obj = typeof item.toObject === "function" ? item.toObject() : { ...item };
        return {
            _id: obj._id || new mongoose.Types.ObjectId(),
            key: obj.key || "",
            title: obj.title || "",
            description: obj.description || "",
            badge: obj.badge || "",
            link: obj.link || "",
            defaultImageKey: obj.defaultImageKey || "",
            useDefaultImage: obj.useDefaultImage ?? true,
            image: {
                url: obj.image?.url || "",
                publicId: obj.image?.publicId || "",
            },
        };
    });

const getInitializedBusinessOpportunities = (page) => {
    const section = page.businessOpportunitiesSection;
    if (section?.initialized) {
        return {
            initialized: true,
            heading: section.heading || "EXPLORE BUSINESS OPPORTUNITIES",
            subheading:
                section.subheading ??
                "Clear pathways for each audience to collaborate, grow, and lead",
            items: cloneOpportunityItems(section.items || []),
        };
    }

    return {
        initialized: true,
        heading: section?.heading || "EXPLORE BUSINESS OPPORTUNITIES",
        subheading:
            section?.subheading ??
            "Clear pathways for each audience to collaborate, grow, and lead",
        items: cloneOpportunityItems(DEFAULT_BUSINESS_OPPORTUNITIES),
    };
};

const findBusinessOpportunityIndex = (items, itemId) =>
    items.findIndex(
        (item) =>
            (item._id && item._id.toString() === itemId) ||
            (item.key && item.key === itemId)
    );

// ---------------------------------------------------------------------------
// Business Opportunities ("EXPLORE BUSINESS OPPORTUNITIES" section)
// Targeted $set updates leave modaIntroSection and charitiesSection untouched.
// ---------------------------------------------------------------------------

export const updateBusinessOpportunitiesMeta = async (req, res) => {
    try {
        const page = await getOrCreateLandingPage();
        const section = getInitializedBusinessOpportunities(page);

        if (typeof req.body?.heading === "string") {
            section.heading = req.body.heading.trim();
        }
        if (typeof req.body?.subheading === "string") {
            section.subheading = req.body.subheading.trim();
        }

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: { businessOpportunitiesSection: section } },
            { new: true }
        );

        res.status(200).json({
            message: "Business opportunities heading updated successfully",
            page: updatedPage,
        });
    } catch (error) {
        console.error("Error updating business opportunities heading:", error);
        res.status(500).json({
            message: "Error updating business opportunities heading",
            error: error.toString(),
        });
    }
};

export const addBusinessOpportunityItem = async (req, res) => {
    try {
        const title = typeof req.body?.title === "string" ? req.body.title.trim() : "";
        const description = typeof req.body?.description === "string" ? req.body.description.trim() : "";
        const badge = typeof req.body?.badge === "string" ? req.body.badge.trim() : "";
        const normalizedLink = normalizeNavigationLink(req.body?.link);

        if (!title) {
            await safeDeleteS3(req.file?.key);
            return res.status(400).json({ message: "Title is required" });
        }
        if (normalizedLink === null) {
            await safeDeleteS3(req.file?.key);
            return res.status(400).json({ message: "Please enter a valid internal path (/...) or http(s) link" });
        }

        const page = await getOrCreateLandingPage();
        const section = getInitializedBusinessOpportunities(page);

        const newItem = {
            _id: new mongoose.Types.ObjectId(),
            key: "",
            title,
            description,
            badge,
            link: normalizedLink,
            defaultImageKey: "",
            useDefaultImage: false,
            image: req.file
                ? { url: req.file.location, publicId: req.file.key }
                : { url: "", publicId: "" },
        };

        section.items.push(newItem);

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: { businessOpportunitiesSection: section } },
            { new: true }
        );

        res.status(201).json({
            message: "Business opportunity card added successfully",
            page: updatedPage,
        });
    } catch (error) {
        await safeDeleteS3(req.file?.key);
        console.error("Error adding business opportunity item:", error);
        res.status(500).json({
            message: "Error adding business opportunity item",
            error: error.toString(),
        });
    }
};

export const updateBusinessOpportunityItem = async (req, res) => {
    try {
        const { itemId } = req.params;
        const page = await getOrCreateLandingPage();
        const section = getInitializedBusinessOpportunities(page);
        const index = findBusinessOpportunityIndex(section.items, itemId);

        if (index === -1) {
            await safeDeleteS3(req.file?.key);
            return res.status(404).json({ message: "Business opportunity item not found" });
        }

        const existing = section.items[index];

        if (typeof req.body?.link === "string") {
            const normalizedLink = normalizeNavigationLink(req.body.link);
            if (normalizedLink === null) {
                await safeDeleteS3(req.file?.key);
                return res.status(400).json({ message: "Please enter a valid internal path (/...) or http(s) link" });
            }
            existing.link = normalizedLink;
        }

        if (typeof req.body?.title === "string") {
            const trimmedTitle = req.body.title.trim();
            if (!trimmedTitle) {
                await safeDeleteS3(req.file?.key);
                return res.status(400).json({ message: "Title cannot be empty" });
            }
            existing.title = trimmedTitle;
        }
        if (typeof req.body?.description === "string") {
            existing.description = req.body.description.trim();
        }
        if (typeof req.body?.badge === "string") {
            existing.badge = req.body.badge.trim();
        }

        const removeImage = req.body?.removeImage === true || req.body?.removeImage === "true";
        const restoreDefaultImage =
            req.body?.restoreDefaultImage === true || req.body?.restoreDefaultImage === "true";

        if (req.file) {
            await safeDeleteS3(existing.image?.publicId);
            existing.image = { url: req.file.location, publicId: req.file.key };
            existing.useDefaultImage = false;
        } else if (restoreDefaultImage && existing.defaultImageKey) {
            await safeDeleteS3(existing.image?.publicId);
            existing.image = { url: "", publicId: "" };
            existing.useDefaultImage = true;
        } else if (removeImage) {
            await safeDeleteS3(existing.image?.publicId);
            existing.image = { url: "", publicId: "" };
            existing.useDefaultImage = false;
        }

        section.items[index] = existing;

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: { businessOpportunitiesSection: section } },
            { new: true }
        );

        res.status(200).json({
            message: "Business opportunity card updated successfully",
            page: updatedPage,
        });
    } catch (error) {
        await safeDeleteS3(req.file?.key);
        console.error("Error updating business opportunity item:", error);
        res.status(500).json({
            message: "Error updating business opportunity item",
            error: error.toString(),
        });
    }
};

export const deleteBusinessOpportunityImage = async (req, res) => {
    try {
        const { itemId } = req.params;
        const page = await getOrCreateLandingPage();
        const section = getInitializedBusinessOpportunities(page);
        const index = findBusinessOpportunityIndex(section.items, itemId);

        if (index === -1) {
            return res.status(404).json({ message: "Business opportunity item not found" });
        }

        const existing = section.items[index];
        await safeDeleteS3(existing.image?.publicId);
        existing.image = { url: "", publicId: "" };
        existing.useDefaultImage = false;
        section.items[index] = existing;

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: { businessOpportunitiesSection: section } },
            { new: true }
        );

        res.status(200).json({
            message: "Image deleted from business opportunity card",
            page: updatedPage,
        });
    } catch (error) {
        console.error("Error deleting business opportunity image:", error);
        res.status(500).json({
            message: "Error deleting business opportunity image",
            error: error.toString(),
        });
    }
};

export const deleteBusinessOpportunityItem = async (req, res) => {
    try {
        const { itemId } = req.params;
        const page = await getOrCreateLandingPage();
        const section = getInitializedBusinessOpportunities(page);
        const index = findBusinessOpportunityIndex(section.items, itemId);

        if (index === -1) {
            return res.status(404).json({ message: "Business opportunity item not found" });
        }

        const [removed] = section.items.splice(index, 1);
        await safeDeleteS3(removed?.image?.publicId);

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: { businessOpportunitiesSection: section } },
            { new: true }
        );

        res.status(200).json({
            message: "Business opportunity card deleted successfully",
            page: updatedPage,
        });
    } catch (error) {
        console.error("Error deleting business opportunity item:", error);
        res.status(500).json({
            message: "Error deleting business opportunity item",
            error: error.toString(),
        });
    }
};

export const reorderBusinessOpportunityItems = async (req, res) => {
    try {
        const { itemIds } = req.body || {};
        if (!Array.isArray(itemIds) || itemIds.length === 0) {
            return res.status(400).json({ message: "itemIds array is required" });
        }

        const page = await getOrCreateLandingPage();
        const section = getInitializedBusinessOpportunities(page);

        const remaining = [...section.items];
        const reordered = [];

        for (const id of itemIds) {
            const idx = findBusinessOpportunityIndex(remaining, String(id));
            if (idx !== -1) {
                reordered.push(remaining.splice(idx, 1)[0]);
            }
        }
        section.items = [...reordered, ...remaining];

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: { businessOpportunitiesSection: section } },
            { new: true }
        );

        res.status(200).json({
            message: "Business opportunity cards reordered successfully",
            page: updatedPage,
        });
    } catch (error) {
        console.error("Error reordering business opportunity items:", error);
        res.status(500).json({
            message: "Error reordering business opportunity items",
            error: error.toString(),
        });
    }
};

// ---------------------------------------------------------------------------
// Landing page content sections (Calling Banner, What's Happening,
// Differentiators, Featured Productions, Charities text, Final CTA)
// ---------------------------------------------------------------------------

export const updateLandingSections = async (req, res) => {
    const uploadedCtaFile = req.files?.finalCtaImage?.[0];
    try {
        let payload = req.body || {};
        if (req.headers["content-type"]?.includes("multipart/form-data") && req.body?.data) {
            try {
                payload = JSON.parse(req.body.data);
            } catch (error) {
                await safeDeleteS3(uploadedCtaFile?.key);
                return res.status(400).json({ message: "Invalid JSON data", error: error.toString() });
            }
        }

        const page = await getOrCreateLandingPage();
        const setFields = {};

        if (payload.callingBanner && typeof payload.callingBanner === "object") {
            const ctaLink = normalizeNavigationLink(payload.callingBanner.ctaLink ?? "");
            if (ctaLink === null) {
                await safeDeleteS3(uploadedCtaFile?.key);
                return res.status(400).json({ message: "Calling banner CTA link must be a valid /path or http(s) URL" });
            }
            setFields.callingBanner = {
                title: typeof payload.callingBanner.title === "string" ? payload.callingBanner.title : page.callingBanner?.title || "",
                subtitle: typeof payload.callingBanner.subtitle === "string" ? payload.callingBanner.subtitle : page.callingBanner?.subtitle || "",
                ctaText: typeof payload.callingBanner.ctaText === "string" ? payload.callingBanner.ctaText : page.callingBanner?.ctaText || "",
                ctaLink,
            };
        }

        if (payload.whatsHappeningSection && typeof payload.whatsHappeningSection === "object") {
            setFields.whatsHappeningSection = {
                heading: typeof payload.whatsHappeningSection.heading === "string" ? payload.whatsHappeningSection.heading : page.whatsHappeningSection?.heading || "",
                eyebrow: typeof payload.whatsHappeningSection.eyebrow === "string" ? payload.whatsHappeningSection.eyebrow : page.whatsHappeningSection?.eyebrow || "",
                ctaText: typeof payload.whatsHappeningSection.ctaText === "string" ? payload.whatsHappeningSection.ctaText : page.whatsHappeningSection?.ctaText || "",
            };
        }

        if (payload.differentiatorsSection && typeof payload.differentiatorsSection === "object") {
            const rawItems = Array.isArray(payload.differentiatorsSection.items)
                ? payload.differentiatorsSection.items
                : [];
            const sanitizedItems = rawItems
                .filter((item) => item && typeof item.title === "string" && item.title.trim())
                .map((item) => ({
                    ...(item._id && mongoose.isValidObjectId(item._id) ? { _id: item._id } : {}),
                    icon: typeof item.icon === "string" && item.icon.trim() ? item.icon.trim() : "Globe",
                    title: item.title.trim(),
                    description: typeof item.description === "string" ? item.description.trim() : "",
                }));
            setFields.differentiatorsSection = {
                initialized: true,
                items: sanitizedItems,
            };
        }

        if (payload.featuredProductionsSection && typeof payload.featuredProductionsSection === "object") {
            setFields.featuredProductionsSection = {
                eyebrow: typeof payload.featuredProductionsSection.eyebrow === "string" ? payload.featuredProductionsSection.eyebrow : page.featuredProductionsSection?.eyebrow || "",
                heading: typeof payload.featuredProductionsSection.heading === "string" ? payload.featuredProductionsSection.heading : page.featuredProductionsSection?.heading || "",
                ctaText: typeof payload.featuredProductionsSection.ctaText === "string" ? payload.featuredProductionsSection.ctaText : page.featuredProductionsSection?.ctaText || "",
            };
        }

        if (payload.charitiesSectionMeta && typeof payload.charitiesSectionMeta === "object") {
            if (typeof payload.charitiesSectionMeta.heading === "string") {
                setFields["charitiesSection.heading"] = payload.charitiesSectionMeta.heading;
            }
            if (typeof payload.charitiesSectionMeta.description === "string") {
                setFields["charitiesSection.description"] = payload.charitiesSectionMeta.description;
            }
        }

        if ((payload.finalCtaSection && typeof payload.finalCtaSection === "object") || uploadedCtaFile) {
            const incoming = payload.finalCtaSection || {};
            const existingCta = page.finalCtaSection?.toObject?.() || page.finalCtaSection || {};

            const primaryCtaLink = normalizeNavigationLink(
                incoming.primaryCtaLink ?? existingCta.primaryCtaLink ?? "/registration"
            );
            const secondaryCtaLink = normalizeNavigationLink(
                incoming.secondaryCtaLink ?? existingCta.secondaryCtaLink ?? "/contact"
            );
            if (primaryCtaLink === null || secondaryCtaLink === null) {
                await safeDeleteS3(uploadedCtaFile?.key);
                return res.status(400).json({ message: "Final CTA links must be valid /path or http(s) URLs" });
            }

            let nextImage = {
                url: existingCta.image?.url || "",
                publicId: existingCta.image?.publicId || "",
            };
            let nextUseDefaultImage = existingCta.useDefaultImage ?? true;

            if (uploadedCtaFile) {
                await safeDeleteS3(existingCta.image?.publicId);
                nextImage = {
                    url: uploadedCtaFile.location,
                    publicId: uploadedCtaFile.key,
                };
                nextUseDefaultImage = false;
            } else if (incoming.restoreDefaultImage) {
                await safeDeleteS3(existingCta.image?.publicId);
                nextImage = { url: "", publicId: "" };
                nextUseDefaultImage = true;
            } else if (incoming.removeImage) {
                await safeDeleteS3(existingCta.image?.publicId);
                nextImage = { url: "", publicId: "" };
                nextUseDefaultImage = false;
            }

            setFields.finalCtaSection = {
                eyebrow: typeof incoming.eyebrow === "string" ? incoming.eyebrow : existingCta.eyebrow || "",
                title: typeof incoming.title === "string" ? incoming.title : existingCta.title || "",
                description: typeof incoming.description === "string" ? incoming.description : existingCta.description || "",
                primaryCtaText: typeof incoming.primaryCtaText === "string" ? incoming.primaryCtaText : existingCta.primaryCtaText || "",
                primaryCtaLink,
                secondaryCtaText: typeof incoming.secondaryCtaText === "string" ? incoming.secondaryCtaText : existingCta.secondaryCtaText || "",
                secondaryCtaLink,
                useDefaultImage: nextUseDefaultImage,
                image: nextImage,
            };
        }

        if (Object.keys(setFields).length === 0) {
            await safeDeleteS3(uploadedCtaFile?.key);
            return res.status(400).json({ message: "No valid section fields provided" });
        }

        const updatedPage = await LandingPage.findByIdAndUpdate(
            page._id,
            { $set: setFields },
            { new: true }
        );

        res.status(200).json({
            message: "Landing page sections updated successfully",
            page: updatedPage,
        });
    } catch (error) {
        await safeDeleteS3(uploadedCtaFile?.key);
        console.error("Error updating landing page sections:", error);
        res.status(500).json({
            message: "Error updating landing page sections",
            error: error.toString(),
        });
    }
};
