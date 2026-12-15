import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import {
    Crop,
    FileText,
    Image as ImageIcon,
    Loader,
    Plus,
    RotateCcw,
    Save,
    Trash2,
    Upload,
} from "lucide-react";
import { baseURL } from "../config/api";
import { compressImageIfNeeded } from "../utils/imageCompression";
import ImageEditorModal from "./ImageEditorModal";
import runwayDefault from "../assets/landing-defaults/runnaway.jpg";

const ICON_OPTIONS = [
    { value: "Globe", label: "Globe (International)" },
    { value: "Sparkles", label: "Sparkles (Productions)" },
    { value: "Handshake", label: "Handshake (Partnerships)" },
    { value: "TrendingUp", label: "Trending Up (Business)" },
    { value: "Users", label: "Users (Network)" },
    { value: "Award", label: "Award (Exposure)" },
];

const DEFAULT_DIFFERENTIATORS = [
    {
        icon: "Globe",
        title: "INTERNATIONAL PLATFORM",
        description: "Global reach connecting designers & markets worldwide",
    },
    {
        icon: "Sparkles",
        title: "PROFESSIONAL PRODUCTIONS",
        description: "World-class runway staging, lighting, and creative direction",
    },
    {
        icon: "Handshake",
        title: "STRATEGIC PARTNERSHIPS",
        description: "High-value corporate, luxury, and cultural alliances",
    },
    {
        icon: "TrendingUp",
        title: "BUSINESS OPPORTUNITIES",
        description: "Direct commercial channels for buyers, brands, and designers",
    },
    {
        icon: "Users",
        title: "GLOBAL NETWORK",
        description: "Extensive network of VIPs, influencers, and industry leaders",
    },
    {
        icon: "Award",
        title: "INDUSTRY EXPOSURE",
        description: "Unmatched international media, press, and digital visibility",
    },
];

const DEFAULT_SECTIONS_STATE = {
    callingBanner: {
        title: "Calling All Designers",
        subtitle: "Showcase your collections on a global stage.",
        ctaText: "Apply to Showcase Today",
        ctaLink: "/service?tab=designer",
    },
    whatsHappeningSection: {
        heading: "WHAT'S HAPPENING",
        eyebrow: "UPCOMING EVENT",
        ctaText: "VIEW EVENT DETAILS",
    },
    differentiators: DEFAULT_DIFFERENTIATORS,
    featuredProductionsSection: {
        eyebrow: "GLOBAL RUNWAYS",
        heading: "FEATURED PRODUCTIONS",
        ctaText: "VIEW GALLERY",
    },
    charitiesSectionMeta: {
        heading: "CHARITIES WE SUPPORT",
        description:
            "Through our productions and partnerships, MWINTL supports charitable initiatives that advance education, community empowerment, and cultural preservation.",
    },
    finalCtaSection: {
        eyebrow: "ELEVATE YOUR FASHION PRESENCE",
        title: "BUILD YOUR BUSINESS\nWITH MWINTL",
        description:
            "Join an international fashion platform creating opportunities, strategic connections, and global impact across premier commercial and cultural markets.",
        primaryCtaText: "APPLY NOW",
        primaryCtaLink: "/registration",
        secondaryCtaText: "INQUIRE ABOUT PARTNERSHIPS",
        secondaryCtaLink: "/contact",
        useDefaultImage: true,
        image: { url: "", publicId: "" },
    },
};

const validImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

const LandingContentSectionsManager = ({ landingData, loading: parentLoading, onPageUpdated }) => {
    const [activeTab, setActiveTab] = useState("banner");
    const [form, setForm] = useState(DEFAULT_SECTIONS_STATE);
    const [saving, setSaving] = useState(false);

    // Final CTA image staging state
    const [newCtaFile, setNewCtaFile] = useState(null);
    const [newCtaPreview, setNewCtaPreview] = useState(null);
    const [removeCtaImage, setRemoveCtaImage] = useState(false);
    const [restoreCtaDefault, setRestoreCtaDefault] = useState(false);

    // Crop modal
    const [editorOpen, setEditorOpen] = useState(false);
    const [editorImageSrc, setEditorImageSrc] = useState(null);
    const [editorFilename, setEditorFilename] = useState("final_cta.jpg");
    const blobUrlsRef = useRef(new Set());

    const trackBlob = (url) => {
        if (url && typeof url === "string" && url.startsWith("blob:")) {
            blobUrlsRef.current.add(url);
        }
        return url;
    };

    const revokeBlob = (url) => {
        if (url && typeof url === "string" && url.startsWith("blob:")) {
            URL.revokeObjectURL(url);
            blobUrlsRef.current.delete(url);
        }
    };

    useEffect(() => {
        const urls = blobUrlsRef.current;
        return () => {
            urls.forEach((url) => URL.revokeObjectURL(url));
            urls.clear();
        };
    }, []);

    const syncFromPage = (page) => {
        if (!page) return;
        setForm({
            callingBanner: {
                title: page.callingBanner?.title ?? DEFAULT_SECTIONS_STATE.callingBanner.title,
                subtitle: page.callingBanner?.subtitle ?? DEFAULT_SECTIONS_STATE.callingBanner.subtitle,
                ctaText: page.callingBanner?.ctaText ?? DEFAULT_SECTIONS_STATE.callingBanner.ctaText,
                ctaLink: page.callingBanner?.ctaLink ?? DEFAULT_SECTIONS_STATE.callingBanner.ctaLink,
            },
            whatsHappeningSection: {
                heading: page.whatsHappeningSection?.heading ?? DEFAULT_SECTIONS_STATE.whatsHappeningSection.heading,
                eyebrow: page.whatsHappeningSection?.eyebrow ?? DEFAULT_SECTIONS_STATE.whatsHappeningSection.eyebrow,
                ctaText: page.whatsHappeningSection?.ctaText ?? DEFAULT_SECTIONS_STATE.whatsHappeningSection.ctaText,
            },
            differentiators: page.differentiatorsSection?.initialized
                ? (page.differentiatorsSection.items || []).map((item) => ({
                      _id: item._id,
                      icon: item.icon || "Globe",
                      title: item.title || "",
                      description: item.description || "",
                  }))
                : DEFAULT_DIFFERENTIATORS,
            featuredProductionsSection: {
                eyebrow: page.featuredProductionsSection?.eyebrow ?? DEFAULT_SECTIONS_STATE.featuredProductionsSection.eyebrow,
                heading: page.featuredProductionsSection?.heading ?? DEFAULT_SECTIONS_STATE.featuredProductionsSection.heading,
                ctaText: page.featuredProductionsSection?.ctaText ?? DEFAULT_SECTIONS_STATE.featuredProductionsSection.ctaText,
            },
            charitiesSectionMeta: {
                heading: page.charitiesSection?.heading ?? DEFAULT_SECTIONS_STATE.charitiesSectionMeta.heading,
                description:
                    page.charitiesSection?.description ??
                    DEFAULT_SECTIONS_STATE.charitiesSectionMeta.description,
            },
            finalCtaSection: {
                eyebrow: page.finalCtaSection?.eyebrow ?? DEFAULT_SECTIONS_STATE.finalCtaSection.eyebrow,
                title: page.finalCtaSection?.title ?? DEFAULT_SECTIONS_STATE.finalCtaSection.title,
                description: page.finalCtaSection?.description ?? DEFAULT_SECTIONS_STATE.finalCtaSection.description,
                primaryCtaText:
                    page.finalCtaSection?.primaryCtaText ?? DEFAULT_SECTIONS_STATE.finalCtaSection.primaryCtaText,
                primaryCtaLink:
                    page.finalCtaSection?.primaryCtaLink ?? DEFAULT_SECTIONS_STATE.finalCtaSection.primaryCtaLink,
                secondaryCtaText:
                    page.finalCtaSection?.secondaryCtaText ?? DEFAULT_SECTIONS_STATE.finalCtaSection.secondaryCtaText,
                secondaryCtaLink:
                    page.finalCtaSection?.secondaryCtaLink ?? DEFAULT_SECTIONS_STATE.finalCtaSection.secondaryCtaLink,
                useDefaultImage: page.finalCtaSection?.useDefaultImage ?? true,
                image: page.finalCtaSection?.image || { url: "", publicId: "" },
            },
        });
        revokeBlob(newCtaPreview);
        setNewCtaFile(null);
        setNewCtaPreview(null);
        setRemoveCtaImage(false);
        setRestoreCtaDefault(false);
    };

    useEffect(() => {
        if (landingData) {
            syncFromPage(landingData);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [landingData]);

    const updateGroupField = (group, field, value) => {
        setForm((prev) => ({
            ...prev,
            [group]: {
                ...prev[group],
                [field]: value,
            },
        }));
    };

    const updateDifferentiator = (index, field, value) => {
        setForm((prev) => ({
            ...prev,
            differentiators: prev.differentiators.map((item, i) =>
                i === index ? { ...item, [field]: value } : item
            ),
        }));
    };

    const addDifferentiator = () => {
        setForm((prev) => ({
            ...prev,
            differentiators: [
                ...prev.differentiators,
                { icon: "Globe", title: "NEW HIGHLIGHT", description: "" },
            ],
        }));
    };

    const removeDifferentiator = (index) => {
        setForm((prev) => ({
            ...prev,
            differentiators: prev.differentiators.filter((_, i) => i !== index),
        }));
    };

    const currentCtaImageSrc = (() => {
        if (newCtaPreview) return newCtaPreview;
        if (removeCtaImage) return null;
        if (restoreCtaDefault) return runwayDefault;
        if (form.finalCtaSection.image?.url) return form.finalCtaSection.image.url;
        if (form.finalCtaSection.useDefaultImage !== false) return runwayDefault;
        return null;
    })();

    const handleSelectCtaImage = (file) => {
        if (!file) return;
        if (!validImageTypes.includes(file.type)) {
            toast.error("Please select a valid image file");
            return;
        }
        const blobUrl = trackBlob(URL.createObjectURL(file));
        setEditorImageSrc(blobUrl);
        setEditorFilename(file.name || "final_cta.jpg");
        setEditorOpen(true);
    };

    const handleCropExistingCtaImage = () => {
        if (!currentCtaImageSrc) return;
        setEditorImageSrc(currentCtaImageSrc);
        setEditorFilename("final_cta.jpg");
        setEditorOpen(true);
    };

    const closeEditor = () => {
        if (editorImageSrc && editorImageSrc.startsWith("blob:") && editorImageSrc !== newCtaPreview) {
            revokeBlob(editorImageSrc);
        }
        setEditorOpen(false);
        setEditorImageSrc(null);
    };

    const handleSaveCroppedCta = async (blob) => {
        const mimeType = blob.type || "image/jpeg";
        const ext = mimeType === "image/png" ? "png" : "jpg";
        const baseName = editorFilename.replace(/\.[^/.]+$/, "");
        const rawFile = new File([blob], `${baseName}.${ext}`, {
            type: mimeType,
            lastModified: Date.now(),
        });
        const optimized = await compressImageIfNeeded(rawFile);
        revokeBlob(newCtaPreview);
        const preview = trackBlob(URL.createObjectURL(optimized));
        setNewCtaFile(optimized);
        setNewCtaPreview(preview);
        setRemoveCtaImage(false);
        setRestoreCtaDefault(false);
        closeEditor();
    };

    const handleSaveAllSections = async (e) => {
        e.preventDefault();
        setSaving(true);

        const payload = {
            callingBanner: form.callingBanner,
            whatsHappeningSection: form.whatsHappeningSection,
            differentiatorsSection: {
                items: form.differentiators,
            },
            featuredProductionsSection: form.featuredProductionsSection,
            charitiesSectionMeta: form.charitiesSectionMeta,
            finalCtaSection: {
                eyebrow: form.finalCtaSection.eyebrow,
                title: form.finalCtaSection.title,
                description: form.finalCtaSection.description,
                primaryCtaText: form.finalCtaSection.primaryCtaText,
                primaryCtaLink: form.finalCtaSection.primaryCtaLink,
                secondaryCtaText: form.finalCtaSection.secondaryCtaText,
                secondaryCtaLink: form.finalCtaSection.secondaryCtaLink,
                removeImage: removeCtaImage,
                restoreDefaultImage: restoreCtaDefault,
            },
        };

        try {
            let response;
            if (newCtaFile) {
                const formData = new FormData();
                formData.append("data", JSON.stringify(payload));
                formData.append("finalCtaImage", newCtaFile);
                response = await axios.put(`${baseURL}/api/landing-page/sections`, formData);
            } else {
                response = await axios.put(`${baseURL}/api/landing-page/sections`, payload);
            }

            const updatedPage = response.data?.page;
            syncFromPage(updatedPage);
            if (onPageUpdated && updatedPage) {
                onPageUpdated(updatedPage);
            }
            toast.success("Landing page content saved");
        } catch (error) {
            console.error("Error saving landing page content:", error);
            toast.error(error.response?.data?.message || "Failed to save landing page content");
        } finally {
            setSaving(false);
        }
    };

    const tabs = [
        { id: "banner", label: "Banner & Headings" },
        { id: "features", label: "Features Strip" },
        { id: "charities", label: "Charities Text" },
        { id: "final-cta", label: "Final CTA & Image" },
    ];

    return (
        <div className="mt-8 rounded-lg border border-[#333] bg-[#1a1a1a] p-6">
            <ImageEditorModal
                isOpen={editorOpen}
                onClose={closeEditor}
                onSave={handleSaveCroppedCta}
                image={editorImageSrc}
                aspect={4 / 3}
            />

            <div className="mb-6 flex flex-col gap-2 border-b border-[#333] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-3">
                        <FileText size={20} className="text-[#C7913E]" />
                        <h2 className="text-xl font-bold text-[#C7913E]">
                            Landing Page Content &amp; Sections
                        </h2>
                    </div>
                    <p className="mt-1 text-sm text-gray-400">
                        Update text, buttons, links, highlights, and CTA imagery displayed on the main user landing page. (Hero videos are managed under Landing Videos, and events under Events.)
                    </p>
                </div>
            </div>

            {parentLoading ? (
                <div className="flex h-32 items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#C7913E] border-t-transparent"></div>
                </div>
            ) : (
                <form onSubmit={handleSaveAllSections} className="space-y-6">
                    {/* Sub-tabs */}
                    <div className="flex flex-wrap gap-2 border-b border-[#2d2d2d] pb-3">
                        {tabs.map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveTab(tab.id)}
                                className={`rounded-md px-3.5 py-2 text-xs font-semibold uppercase tracking-wider transition ${
                                    activeTab === tab.id
                                        ? "bg-[#C7913E] text-black"
                                        : "border border-[#333] bg-[#141414] text-gray-300 hover:border-[#C7913E]/60 hover:text-white"
                                }`}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {activeTab === "banner" && (
                        <div className="grid gap-6 lg:grid-cols-2">
                            {/* Calling All Designers Banner */}
                            <div className="space-y-3 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                                <h3 className="text-sm font-bold uppercase tracking-wider text-[#E9B161]">
                                    Hero Bottom Gold Banner
                                </h3>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-400">Title</label>
                                    <input
                                        type="text"
                                        value={form.callingBanner.title}
                                        onChange={(e) => updateGroupField("callingBanner", "title", e.target.value)}
                                        className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-400">Subtitle</label>
                                    <input
                                        type="text"
                                        value={form.callingBanner.subtitle}
                                        onChange={(e) => updateGroupField("callingBanner", "subtitle", e.target.value)}
                                        className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Button Text</label>
                                        <input
                                            type="text"
                                            value={form.callingBanner.ctaText}
                                            onChange={(e) => updateGroupField("callingBanner", "ctaText", e.target.value)}
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Button Link</label>
                                        <input
                                            type="text"
                                            value={form.callingBanner.ctaLink}
                                            onChange={(e) => updateGroupField("callingBanner", "ctaLink", e.target.value)}
                                            placeholder="/service?tab=designer"
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* What's Happening & Featured Productions Headings */}
                            <div className="space-y-4">
                                <div className="space-y-3 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#E9B161]">
                                        What&apos;s Happening Section Labels
                                    </h3>
                                    <div className="grid grid-cols-2 gap-3">
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-400">Section Heading</label>
                                            <input
                                                type="text"
                                                value={form.whatsHappeningSection.heading}
                                                onChange={(e) =>
                                                    updateGroupField("whatsHappeningSection", "heading", e.target.value)
                                                }
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-400">Eyebrow Label</label>
                                            <input
                                                type="text"
                                                value={form.whatsHappeningSection.eyebrow}
                                                onChange={(e) =>
                                                    updateGroupField("whatsHappeningSection", "eyebrow", e.target.value)
                                                }
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Button Text</label>
                                        <input
                                            type="text"
                                            value={form.whatsHappeningSection.ctaText}
                                            onChange={(e) =>
                                                updateGroupField("whatsHappeningSection", "ctaText", e.target.value)
                                            }
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-3 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                                    <h3 className="text-sm font-bold uppercase tracking-wider text-[#E9B161]">
                                        Featured Productions Labels
                                    </h3>
                                    <div className="grid grid-cols-3 gap-3">
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-400">Eyebrow</label>
                                            <input
                                                type="text"
                                                value={form.featuredProductionsSection.eyebrow}
                                                onChange={(e) =>
                                                    updateGroupField("featuredProductionsSection", "eyebrow", e.target.value)
                                                }
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-400">Heading</label>
                                            <input
                                                type="text"
                                                value={form.featuredProductionsSection.heading}
                                                onChange={(e) =>
                                                    updateGroupField("featuredProductionsSection", "heading", e.target.value)
                                                }
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-xs text-gray-400">Button Text</label>
                                            <input
                                                type="text"
                                                value={form.featuredProductionsSection.ctaText}
                                                onChange={(e) =>
                                                    updateGroupField("featuredProductionsSection", "ctaText", e.target.value)
                                                }
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    )}

                    {activeTab === "features" && (
                        <div className="space-y-4">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <p className="text-sm text-gray-400">
                                    Highlights strip displayed below Explore Business Opportunities.
                                </p>
                                <div className="flex gap-2">
                                    <button
                                        type="button"
                                        onClick={() =>
                                            setForm((prev) => ({
                                                ...prev,
                                                differentiators: DEFAULT_DIFFERENTIATORS,
                                            }))
                                        }
                                        className="inline-flex items-center gap-1.5 rounded border border-[#444] px-3 py-1.5 text-xs text-gray-300 hover:bg-white/5"
                                    >
                                        <RotateCcw size={13} />
                                        Reset Defaults
                                    </button>
                                    <button
                                        type="button"
                                        onClick={addDifferentiator}
                                        className="inline-flex items-center gap-1.5 rounded bg-[#C7913E] px-3 py-1.5 text-xs font-semibold text-black hover:bg-[#b07d2f]"
                                    >
                                        <Plus size={13} />
                                        Add Highlight
                                    </button>
                                </div>
                            </div>

                            <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                                {form.differentiators.map((item, idx) => (
                                    <div
                                        key={item._id || idx}
                                        className="space-y-3 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4"
                                    >
                                        <div className="flex items-center justify-between">
                                            <span className="text-xs font-semibold uppercase tracking-wider text-[#E9B161]">
                                                Item #{idx + 1}
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => removeDifferentiator(idx)}
                                                className="rounded p-1 text-red-400 hover:bg-red-500/10"
                                                title="Remove highlight"
                                            >
                                                <Trash2 size={14} />
                                            </button>
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11px] text-gray-400">Icon</label>
                                            <select
                                                value={item.icon}
                                                onChange={(e) => updateDifferentiator(idx, "icon", e.target.value)}
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-2.5 py-1.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            >
                                                {ICON_OPTIONS.map((opt) => (
                                                    <option key={opt.value} value={opt.value}>
                                                        {opt.label}
                                                    </option>
                                                ))}
                                            </select>
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11px] text-gray-400">Title</label>
                                            <input
                                                type="text"
                                                value={item.title}
                                                onChange={(e) => updateDifferentiator(idx, "title", e.target.value)}
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-2.5 py-1.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11px] text-gray-400">Description</label>
                                            <textarea
                                                rows={2}
                                                value={item.description}
                                                onChange={(e) => updateDifferentiator(idx, "description", e.target.value)}
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-2.5 py-1.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {activeTab === "charities" && (
                        <div className="space-y-4 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                            <h3 className="text-sm font-bold uppercase tracking-wider text-[#E9B161]">
                                Charities We Support — Heading &amp; Description
                            </h3>
                            <p className="text-xs text-gray-400">
                                Logos are managed directly in the &ldquo;Charities We Support — Logos&rdquo; panel below.
                            </p>
                            <div>
                                <label className="mb-1 block text-xs text-gray-400">Heading</label>
                                <input
                                    type="text"
                                    value={form.charitiesSectionMeta.heading}
                                    onChange={(e) =>
                                        updateGroupField("charitiesSectionMeta", "heading", e.target.value)
                                    }
                                    className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                />
                            </div>
                            <div>
                                <label className="mb-1 block text-xs text-gray-400">Description</label>
                                <textarea
                                    rows={3}
                                    value={form.charitiesSectionMeta.description}
                                    onChange={(e) =>
                                        updateGroupField("charitiesSectionMeta", "description", e.target.value)
                                    }
                                    className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                />
                            </div>
                        </div>
                    )}

                    {activeTab === "final-cta" && (
                        <div className="grid gap-6 lg:grid-cols-[1.2fr_0.8fr]">
                            <div className="space-y-3 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                                <h3 className="text-sm font-bold uppercase tracking-wider text-[#E9B161]">
                                    Final Call To Action Text &amp; Buttons
                                </h3>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-400">Eyebrow</label>
                                    <input
                                        type="text"
                                        value={form.finalCtaSection.eyebrow}
                                        onChange={(e) => updateGroupField("finalCtaSection", "eyebrow", e.target.value)}
                                        className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-400">Heading (line breaks supported)</label>
                                    <textarea
                                        rows={2}
                                        value={form.finalCtaSection.title}
                                        onChange={(e) => updateGroupField("finalCtaSection", "title", e.target.value)}
                                        className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs text-gray-400">Description</label>
                                    <textarea
                                        rows={3}
                                        value={form.finalCtaSection.description}
                                        onChange={(e) => updateGroupField("finalCtaSection", "description", e.target.value)}
                                        className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Primary Button Text</label>
                                        <input
                                            type="text"
                                            value={form.finalCtaSection.primaryCtaText}
                                            onChange={(e) =>
                                                updateGroupField("finalCtaSection", "primaryCtaText", e.target.value)
                                            }
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Primary Button Link</label>
                                        <input
                                            type="text"
                                            value={form.finalCtaSection.primaryCtaLink}
                                            onChange={(e) =>
                                                updateGroupField("finalCtaSection", "primaryCtaLink", e.target.value)
                                            }
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Secondary Button Text</label>
                                        <input
                                            type="text"
                                            value={form.finalCtaSection.secondaryCtaText}
                                            onChange={(e) =>
                                                updateGroupField("finalCtaSection", "secondaryCtaText", e.target.value)
                                            }
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                    <div>
                                        <label className="mb-1 block text-xs text-gray-400">Secondary Button Link</label>
                                        <input
                                            type="text"
                                            value={form.finalCtaSection.secondaryCtaLink}
                                            onChange={(e) =>
                                                updateGroupField("finalCtaSection", "secondaryCtaLink", e.target.value)
                                            }
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                </div>
                            </div>

                            {/* Final CTA Left Image */}
                            <div className="space-y-3 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                                <h3 className="text-sm font-bold uppercase tracking-wider text-[#E9B161]">
                                    Final CTA Left Image (Croppable)
                                </h3>
                                <div className="overflow-hidden rounded-lg border border-[#333] bg-black">
                                    {currentCtaImageSrc ? (
                                        <img
                                            src={currentCtaImageSrc}
                                            alt="Final CTA preview"
                                            className="h-56 w-full object-cover object-top"
                                        />
                                    ) : (
                                        <div className="flex h-56 flex-col items-center justify-center text-gray-500">
                                            <ImageIcon size={32} className="mb-2 opacity-50" />
                                            <span className="text-xs">No image selected</span>
                                        </div>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-2">
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#C7913E] px-3 py-2 text-xs font-semibold text-black hover:bg-[#b07d2f]">
                                        <Upload size={14} />
                                        {currentCtaImageSrc ? "Replace & Crop" : "Upload & Crop"}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                e.target.value = "";
                                                if (file) handleSelectCtaImage(file);
                                            }}
                                        />
                                    </label>
                                    {currentCtaImageSrc && (
                                        <button
                                            type="button"
                                            onClick={handleCropExistingCtaImage}
                                            className="inline-flex items-center gap-1.5 rounded border border-[#444] bg-[#222] px-3 py-2 text-xs text-gray-200 hover:border-[#C7913E]"
                                        >
                                            <Crop size={14} />
                                            Crop
                                        </button>
                                    )}
                                    {currentCtaImageSrc && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                revokeBlob(newCtaPreview);
                                                setNewCtaFile(null);
                                                setNewCtaPreview(null);
                                                setRestoreCtaDefault(false);
                                                setRemoveCtaImage(true);
                                            }}
                                            className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-3 py-2 text-xs text-red-400 hover:bg-red-500/20"
                                        >
                                            <Trash2 size={14} />
                                            Delete Image
                                        </button>
                                    )}
                                    {(form.finalCtaSection.image?.url || removeCtaImage || newCtaFile) && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                revokeBlob(newCtaPreview);
                                                setNewCtaFile(null);
                                                setNewCtaPreview(null);
                                                setRemoveCtaImage(false);
                                                setRestoreCtaDefault(true);
                                            }}
                                            className="inline-flex items-center gap-1.5 rounded border border-[#444] px-3 py-2 text-xs text-gray-300 hover:bg-white/5"
                                        >
                                            <RotateCcw size={14} />
                                            Restore Default
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex justify-end border-t border-[#2d2d2d] pt-4">
                        <button
                            type="submit"
                            disabled={saving}
                            className="inline-flex items-center gap-2 rounded bg-[#C7913E] px-5 py-2.5 text-sm font-semibold text-black transition hover:bg-[#b07d2f] disabled:opacity-50"
                        >
                            {saving ? <Loader className="animate-spin" size={16} /> : <Save size={16} />}
                            Save Landing Page Content
                        </button>
                    </div>
                </form>
            )}
        </div>
    );
};

export default LandingContentSectionsManager;
