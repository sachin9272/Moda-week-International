import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import {
    ArrowLeft,
    ArrowRight,
    Briefcase,
    Check,
    Crop,
    Image as ImageIcon,
    Link2,
    Loader,
    Plus,
    RotateCcw,
    Trash2,
    Upload,
    X,
} from "lucide-react";
import { baseURL } from "../config/api";
import { compressImageIfNeeded } from "../utils/imageCompression";
import ImageEditorModal from "./ImageEditorModal";

import designer1Default from "../assets/landing-defaults/designer1.jpg";
import ourServiceDefault from "../assets/landing-defaults/ourservice.jpg";
import addon1Default from "../assets/landing-defaults/addon1.jpg";
import addon3Default from "../assets/landing-defaults/addon3.jpg";
import eventRsvpDefault from "../assets/landing-defaults/eventrsvp.jpg";

const DEFAULT_IMAGE_MAP = {
    designer1: designer1Default,
    ourServiceImg: ourServiceDefault,
    addon1: addon1Default,
    addon3: addon3Default,
    eventRsvpImg: eventRsvpDefault,
};

const DEFAULT_ITEMS = [
    {
        _id: "designers",
        key: "designers",
        title: "DESIGNERS",
        description: "Showcase your collection on an international stage.",
        badge: "RUNWAY",
        link: "/service?tab=designer",
        defaultImageKey: "designer1",
        useDefaultImage: true,
        image: { url: "", publicId: "" },
    },
    {
        _id: "sponsors",
        key: "sponsors",
        title: "SPONSORS",
        description: "Align your brand with a global fashion platform.",
        badge: "ALLIANCE",
        link: "/service?tab=sponsor",
        defaultImageKey: "ourServiceImg",
        useDefaultImage: true,
        image: { url: "", publicId: "" },
    },
    {
        _id: "exhibitors",
        key: "exhibitors",
        title: "EXHIBITORS",
        description: "Present your products and services.",
        badge: "EXHIBITION",
        link: "/service?tab=service",
        defaultImageKey: "addon1",
        useDefaultImage: true,
        image: { url: "", publicId: "" },
    },
    {
        _id: "brands",
        key: "brands",
        title: "BRANDS",
        description: "Create strategic partnerships.",
        badge: "COMMERCE",
        link: "/service?tab=buyer",
        defaultImageKey: "addon3",
        useDefaultImage: true,
        image: { url: "", publicId: "" },
    },
    {
        _id: "media",
        key: "media",
        title: "MEDIA",
        description: "Gain exclusive access and coverage.",
        badge: "PRESS",
        link: "/news-room",
        defaultImageKey: "eventRsvpImg",
        useDefaultImage: true,
        image: { url: "", publicId: "" },
    },
];

const validImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif"];

const getItemId = (item) => item._id || item.key;

const resolveCardImage = (item) => {
    if (item?.image?.url) return item.image.url;
    if (item?.useDefaultImage !== false && item?.defaultImageKey && DEFAULT_IMAGE_MAP[item.defaultImageKey]) {
        return DEFAULT_IMAGE_MAP[item.defaultImageKey];
    }
    return null;
};

const BusinessOpportunitiesManager = ({ landingData, loading: parentLoading, onPageUpdated }) => {
    const [items, setItems] = useState(DEFAULT_ITEMS);
    const [heading, setHeading] = useState("EXPLORE BUSINESS OPPORTUNITIES");
    const [subheading, setSubheading] = useState(
        "Clear pathways for each audience to collaborate, grow, and lead"
    );
    const [savedHeading, setSavedHeading] = useState("EXPLORE BUSINESS OPPORTUNITIES");
    const [savedSubheading, setSavedSubheading] = useState(
        "Clear pathways for each audience to collaborate, grow, and lead"
    );
    const [savingMeta, setSavingMeta] = useState(false);

    // Draft text edits keyed by itemId
    const [drafts, setDrafts] = useState({});
    const [busyItemId, setBusyItemId] = useState(null);
    const [reordering, setReordering] = useState(false);

    // Delete card confirmation modal
    const [deleteCardTarget, setDeleteCardTarget] = useState(null);
    const [deletingCard, setDeletingCard] = useState(false);

    // Add new card modal
    const [showAddModal, setShowAddModal] = useState(false);
    const [newCard, setNewCard] = useState({
        title: "",
        badge: "",
        description: "",
        link: "",
        imageFile: null,
        imagePreview: null,
    });
    const [addingCard, setAddingCard] = useState(false);

    // ImageEditorModal state
    const [editorOpen, setEditorOpen] = useState(false);
    const [editorImageSrc, setEditorImageSrc] = useState(null);
    // { mode: 'new-card' } or { mode: 'existing-card', itemId: string, filename: string }
    const [editorContext, setEditorContext] = useState(null);
    const createdBlobUrlsRef = useRef(new Set());

    const trackBlobUrl = (url) => {
        if (url && typeof url === "string" && url.startsWith("blob:")) {
            createdBlobUrlsRef.current.add(url);
        }
        return url;
    };

    const revokeBlobUrl = (url) => {
        if (url && typeof url === "string" && url.startsWith("blob:")) {
            URL.revokeObjectURL(url);
            createdBlobUrlsRef.current.delete(url);
        }
    };

    useEffect(() => {
        const urls = createdBlobUrlsRef.current;
        return () => {
            urls.forEach((url) => URL.revokeObjectURL(url));
            urls.clear();
        };
    }, []);

    const syncFromPage = (page) => {
        const section = page?.businessOpportunitiesSection;
        const nextHeading = section?.heading || "EXPLORE BUSINESS OPPORTUNITIES";
        const nextSubheading =
            section?.subheading ?? "Clear pathways for each audience to collaborate, grow, and lead";
        const nextItems = section?.initialized
            ? section.items || []
            : DEFAULT_ITEMS;

        setHeading(nextHeading);
        setSavedHeading(nextHeading);
        setSubheading(nextSubheading);
        setSavedSubheading(nextSubheading);
        setItems(nextItems);
        setDrafts(
            Object.fromEntries(
                nextItems.map((item) => [
                    getItemId(item),
                    {
                        title: item.title || "",
                        badge: item.badge || "",
                        description: item.description || "",
                        link: item.link || "",
                    },
                ])
            )
        );
    };

    useEffect(() => {
        if (landingData) {
            syncFromPage(landingData);
        }
    }, [landingData]);

    const applyUpdatedPage = (updatedPage) => {
        if (!updatedPage) return;
        syncFromPage(updatedPage);
        if (onPageUpdated) {
            onPageUpdated(updatedPage);
        }
    };

    const handleSaveMeta = async () => {
        setSavingMeta(true);
        try {
            const response = await axios.patch(`${baseURL}/api/landing-page/business-opportunities`, {
                heading,
                subheading,
            });
            applyUpdatedPage(response.data?.page);
            toast.success("Section heading updated");
        } catch (error) {
            console.error("Error updating business opportunities heading:", error);
            toast.error(error.response?.data?.message || "Failed to update section heading");
        } finally {
            setSavingMeta(false);
        }
    };

    const updateDraft = (itemId, field, value) => {
        setDrafts((prev) => ({
            ...prev,
            [itemId]: {
                ...(prev[itemId] || {}),
                [field]: value,
            },
        }));
    };

    const isCardDirty = (item) => {
        const id = getItemId(item);
        const draft = drafts[id];
        if (!draft) return false;
        return (
            draft.title.trim() !== (item.title || "") ||
            draft.badge.trim() !== (item.badge || "") ||
            draft.description.trim() !== (item.description || "") ||
            draft.link.trim() !== (item.link || "")
        );
    };

    const handleSaveCardDetails = async (item) => {
        const itemId = getItemId(item);
        const draft = drafts[itemId];
        if (!draft?.title?.trim()) {
            toast.error("Card title cannot be empty");
            return;
        }

        setBusyItemId(itemId);
        try {
            const response = await axios.put(
                `${baseURL}/api/landing-page/business-opportunities/items/${itemId}`,
                {
                    title: draft.title.trim(),
                    badge: draft.badge.trim(),
                    description: draft.description.trim(),
                    link: draft.link.trim(),
                }
            );
            applyUpdatedPage(response.data?.page);
            toast.success(`${draft.title.trim()} updated`);
        } catch (error) {
            console.error("Error updating opportunity card:", error);
            toast.error(error.response?.data?.message || "Failed to update card");
        } finally {
            setBusyItemId(null);
        }
    };

    const openCropperForNewFile = (file, context) => {
        if (!file) return;
        if (!validImageTypes.includes(file.type)) {
            toast.error("Please select a valid image file (JPG, PNG, WEBP, GIF, AVIF)");
            return;
        }
        const blobUrl = trackBlobUrl(URL.createObjectURL(file));
        setEditorImageSrc(blobUrl);
        setEditorContext({
            ...context,
            filename: file.name || "opportunity_image.jpg",
        });
        setEditorOpen(true);
    };

    const openCropperForExistingCard = (item) => {
        const imgSrc = resolveCardImage(item);
        if (!imgSrc) {
            toast.error("No image available to crop");
            return;
        }
        setEditorImageSrc(imgSrc);
        setEditorContext({
            mode: "existing-card",
            itemId: getItemId(item),
            filename: `${(item.title || "opportunity").toLowerCase().replace(/[^a-z0-9]+/g, "-")}.jpg`,
        });
        setEditorOpen(true);
    };

    const closeEditor = () => {
        if (editorImageSrc && editorImageSrc.startsWith("blob:")) {
            revokeBlobUrl(editorImageSrc);
        }
        setEditorOpen(false);
        setEditorImageSrc(null);
        setEditorContext(null);
    };

    const handleSaveCroppedImage = async (blob) => {
        const mimeType = blob.type || "image/jpeg";
        const ext = mimeType === "image/png" ? "png" : "jpg";
        const baseName = (editorContext?.filename || "opportunity_image").replace(/\.[^/.]+$/, "");
        const rawFile = new File([blob], `${baseName}.${ext}`, {
            type: mimeType,
            lastModified: Date.now(),
        });
        const optimizedFile = await compressImageIfNeeded(rawFile);

        if (editorContext?.mode === "new-card") {
            revokeBlobUrl(newCard.imagePreview);
            const previewUrl = trackBlobUrl(URL.createObjectURL(optimizedFile));
            setNewCard((prev) => ({
                ...prev,
                imageFile: optimizedFile,
                imagePreview: previewUrl,
            }));
            closeEditor();
            return;
        }

        if (editorContext?.mode === "existing-card" && editorContext.itemId) {
            const targetId = editorContext.itemId;
            closeEditor();
            setBusyItemId(targetId);
            try {
                const formData = new FormData();
                formData.append("image", optimizedFile);
                const response = await axios.put(
                    `${baseURL}/api/landing-page/business-opportunities/items/${targetId}`,
                    formData
                );
                applyUpdatedPage(response.data?.page);
                toast.success("Card image cropped and updated");
            } catch (error) {
                console.error("Error uploading cropped opportunity image:", error);
                toast.error(error.response?.data?.message || "Failed to upload cropped image");
            } finally {
                setBusyItemId(null);
            }
        }
    };

    const handleDeleteCardImage = async (item) => {
        const itemId = getItemId(item);
        setBusyItemId(itemId);
        try {
            const response = await axios.delete(
                `${baseURL}/api/landing-page/business-opportunities/items/${itemId}/image`
            );
            applyUpdatedPage(response.data?.page);
            toast.success("Image removed from card");
        } catch (error) {
            console.error("Error deleting opportunity image:", error);
            toast.error(error.response?.data?.message || "Failed to remove image");
        } finally {
            setBusyItemId(null);
        }
    };

    const handleRestoreDefaultImage = async (item) => {
        const itemId = getItemId(item);
        setBusyItemId(itemId);
        try {
            const response = await axios.put(
                `${baseURL}/api/landing-page/business-opportunities/items/${itemId}`,
                { restoreDefaultImage: true }
            );
            applyUpdatedPage(response.data?.page);
            toast.success("Default image restored");
        } catch (error) {
            console.error("Error restoring default image:", error);
            toast.error(error.response?.data?.message || "Failed to restore default image");
        } finally {
            setBusyItemId(null);
        }
    };

    const handleMoveCard = async (index, direction) => {
        const nextIndex = index + direction;
        if (nextIndex < 0 || nextIndex >= items.length) return;

        const reordered = [...items];
        const [moved] = reordered.splice(index, 1);
        reordered.splice(nextIndex, 0, moved);
        setItems(reordered);
        setReordering(true);

        try {
            const response = await axios.put(
                `${baseURL}/api/landing-page/business-opportunities/reorder`,
                { itemIds: reordered.map((it) => getItemId(it)) }
            );
            applyUpdatedPage(response.data?.page);
            toast.success("Card order updated");
        } catch (error) {
            console.error("Error reordering cards:", error);
            toast.error("Failed to reorder cards");
            if (landingData) syncFromPage(landingData);
        } finally {
            setReordering(false);
        }
    };

    const handleDeleteCard = async () => {
        if (!deleteCardTarget) return;
        const itemId = getItemId(deleteCardTarget);
        setDeletingCard(true);
        try {
            const response = await axios.delete(
                `${baseURL}/api/landing-page/business-opportunities/items/${itemId}`
            );
            applyUpdatedPage(response.data?.page);
            setDeleteCardTarget(null);
            toast.success("Opportunity card deleted");
        } catch (error) {
            console.error("Error deleting opportunity card:", error);
            toast.error(error.response?.data?.message || "Failed to delete card");
        } finally {
            setDeletingCard(false);
        }
    };

    const resetAddModal = () => {
        revokeBlobUrl(newCard.imagePreview);
        setNewCard({
            title: "",
            badge: "",
            description: "",
            link: "",
            imageFile: null,
            imagePreview: null,
        });
        setShowAddModal(false);
    };

    const handleAddCardSubmit = async (e) => {
        e.preventDefault();
        if (!newCard.title.trim()) {
            toast.error("Please enter a card title");
            return;
        }

        setAddingCard(true);
        const formData = new FormData();
        formData.append("title", newCard.title.trim());
        formData.append("badge", newCard.badge.trim());
        formData.append("description", newCard.description.trim());
        formData.append("link", newCard.link.trim());
        if (newCard.imageFile) {
            formData.append("image", newCard.imageFile);
        }

        try {
            const response = await axios.post(
                `${baseURL}/api/landing-page/business-opportunities/items`,
                formData
            );
            applyUpdatedPage(response.data?.page);
            resetAddModal();
            toast.success("Business opportunity card added");
        } catch (error) {
            console.error("Error adding business opportunity card:", error);
            toast.error(error.response?.data?.message || "Failed to add card");
        } finally {
            setAddingCard(false);
        }
    };

    const isMetaDirty =
        heading.trim() !== savedHeading.trim() || subheading.trim() !== savedSubheading.trim();

    return (
        <div className="mt-8 rounded-lg border border-[#333] bg-[#1a1a1a] p-6">
            <ImageEditorModal
                isOpen={editorOpen}
                onClose={closeEditor}
                onSave={handleSaveCroppedImage}
                image={editorImageSrc}
                aspect={3 / 4}
            />

            {/* Header */}
            <div className="mb-6 flex flex-col gap-3 border-b border-[#333] pb-4 sm:flex-row sm:items-center sm:justify-between">
                <div>
                    <div className="flex items-center gap-3">
                        <Briefcase size={20} className="text-[#C7913E]" />
                        <h2 className="text-xl font-bold text-[#C7913E]">
                            Explore Business Opportunities
                        </h2>
                    </div>
                    <p className="mt-1 text-sm text-gray-400">
                        Add, crop, update, reorder, or delete cards and images in the &ldquo;EXPLORE BUSINESS OPPORTUNITIES&rdquo; section. All image uploads include cropping (recommended 3:4 portrait).
                    </p>
                </div>
                <button
                    type="button"
                    onClick={() => setShowAddModal(true)}
                    className="inline-flex shrink-0 items-center gap-2 rounded bg-[#C7913E] px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-[#b07d2f]"
                >
                    <Plus size={16} />
                    Add Opportunity Card
                </button>
            </div>

            {/* Section heading & subheading */}
            <div className="mb-8 rounded-lg border border-[#2d2d2d] bg-[#141414] p-4">
                <div className="grid gap-4 md:grid-cols-[1fr_1.4fr_auto] md:items-end">
                    <div>
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-gray-400">
                            Section Heading
                        </label>
                        <input
                            type="text"
                            value={heading}
                            onChange={(e) => setHeading(e.target.value)}
                            placeholder="EXPLORE BUSINESS OPPORTUNITIES"
                            className="w-full rounded border border-[#444] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                        />
                    </div>
                    <div>
                        <label className="mb-1 block text-xs font-medium uppercase tracking-wider text-gray-400">
                            Section Subheading
                        </label>
                        <input
                            type="text"
                            value={subheading}
                            onChange={(e) => setSubheading(e.target.value)}
                            placeholder="Clear pathways for each audience to collaborate, grow, and lead"
                            className="w-full rounded border border-[#444] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                        />
                    </div>
                    <button
                        type="button"
                        onClick={handleSaveMeta}
                        disabled={!isMetaDirty || savingMeta}
                        className="inline-flex items-center justify-center gap-2 rounded bg-[#C7913E] px-4 py-2 text-sm font-semibold text-black transition-colors hover:bg-[#b07d2f] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                        {savingMeta ? <Loader className="animate-spin" size={16} /> : <Check size={16} />}
                        Save Heading
                    </button>
                </div>
            </div>

            {/* Cards Grid */}
            {parentLoading ? (
                <div className="flex h-40 items-center justify-center">
                    <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#C7913E] border-t-transparent"></div>
                </div>
            ) : items.length === 0 ? (
                <div className="flex h-44 flex-col items-center justify-center rounded-xl border border-dashed border-[#444] bg-[#0f0f0f] text-neutral-500">
                    <ImageIcon size={30} className="mb-2 opacity-60" />
                    <p className="text-sm">No business opportunity cards yet. Click &ldquo;Add Opportunity Card&rdquo; to create one.</p>
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-3">
                    {items.map((item, idx) => {
                        const itemId = getItemId(item);
                        const cardImage = resolveCardImage(item);
                        const isCustomImage = Boolean(item.image?.url);
                        const isDefaultImage = !isCustomImage && Boolean(cardImage);
                        const isBusy = busyItemId === itemId;
                        const draft = drafts[itemId] || {
                            title: item.title || "",
                            badge: item.badge || "",
                            description: item.description || "",
                            link: item.link || "",
                        };
                        const dirty = isCardDirty(item);

                        return (
                            <div
                                key={itemId}
                                className="flex flex-col overflow-hidden rounded-xl border border-[#333] bg-[#141414]"
                            >
                                {/* Image Preview + Crop/Upload/Delete Actions */}
                                <div className="relative aspect-[3/4] w-full overflow-hidden bg-[#0b0b0b]">
                                    {cardImage ? (
                                        <img
                                            src={cardImage}
                                            alt={item.title}
                                            className="h-full w-full object-cover object-top"
                                        />
                                    ) : (
                                        <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#191919] to-[#0b0b0b] text-gray-500">
                                            <ImageIcon size={34} className="mb-2 opacity-50" />
                                            <span className="text-xs uppercase tracking-wider">No Image</span>
                                        </div>
                                    )}

                                    <div className="absolute left-3 top-3 flex items-center gap-1.5">
                                        <span className="rounded bg-black/75 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-[#E9B161] backdrop-blur-sm">
                                            {isCustomImage
                                                ? "Custom Image"
                                                : isDefaultImage
                                                ? "Default Image"
                                                : "No Image"}
                                        </span>
                                    </div>

                                    {/* Reorder & Delete Card Controls */}
                                    <div className="absolute right-3 top-3 flex items-center gap-1.5">
                                        <button
                                            type="button"
                                            onClick={() => handleMoveCard(idx, -1)}
                                            disabled={idx === 0 || reordering || isBusy}
                                            className="rounded bg-black/75 p-1.5 text-white transition hover:bg-black disabled:opacity-35"
                                            title="Move earlier"
                                        >
                                            <ArrowLeft size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => handleMoveCard(idx, 1)}
                                            disabled={idx === items.length - 1 || reordering || isBusy}
                                            className="rounded bg-black/75 p-1.5 text-white transition hover:bg-black disabled:opacity-35"
                                            title="Move later"
                                        >
                                            <ArrowRight size={14} />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setDeleteCardTarget(item)}
                                            disabled={isBusy}
                                            className="rounded bg-red-600/90 p-1.5 text-white transition hover:bg-red-700 disabled:opacity-40"
                                            title="Delete entire card"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>

                                    {isBusy && (
                                        <div className="absolute inset-0 flex items-center justify-center bg-black/70">
                                            <Loader className="animate-spin text-[#C7913E]" size={28} />
                                        </div>
                                    )}
                                </div>

                                {/* Image Toolbar */}
                                <div className="flex flex-wrap gap-2 border-b border-[#2a2a2a] bg-[#181818] p-3">
                                    <label className="inline-flex cursor-pointer items-center gap-1.5 rounded bg-[#C7913E] px-2.5 py-1.5 text-xs font-semibold text-black transition hover:bg-[#b07d2f]">
                                        <Upload size={13} />
                                        {cardImage ? "Replace & Crop" : "Add & Crop Image"}
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            disabled={isBusy}
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                e.target.value = "";
                                                if (file) {
                                                    openCropperForNewFile(file, {
                                                        mode: "existing-card",
                                                        itemId,
                                                    });
                                                }
                                            }}
                                        />
                                    </label>

                                    {cardImage && (
                                        <button
                                            type="button"
                                            onClick={() => openCropperForExistingCard(item)}
                                            disabled={isBusy}
                                            className="inline-flex items-center gap-1.5 rounded border border-[#444] bg-[#222] px-2.5 py-1.5 text-xs font-medium text-gray-200 transition hover:border-[#C7913E] hover:text-white disabled:opacity-40"
                                        >
                                            <Crop size={13} />
                                            Crop
                                        </button>
                                    )}

                                    {cardImage && (
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteCardImage(item)}
                                            disabled={isBusy}
                                            className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-2.5 py-1.5 text-xs font-medium text-red-400 transition hover:bg-red-500/20 disabled:opacity-40"
                                        >
                                            <Trash2 size={13} />
                                            Delete Image
                                        </button>
                                    )}

                                    {item.defaultImageKey && (isCustomImage || !cardImage) && (
                                        <button
                                            type="button"
                                            onClick={() => handleRestoreDefaultImage(item)}
                                            disabled={isBusy}
                                            className="inline-flex items-center gap-1.5 rounded border border-[#444] px-2.5 py-1.5 text-xs font-medium text-gray-300 transition hover:bg-white/5 disabled:opacity-40"
                                            title="Restore original default image"
                                        >
                                            <RotateCcw size={13} />
                                            Restore Default
                                        </button>
                                    )}
                                </div>

                                {/* Card Content Fields */}
                                <div className="flex flex-1 flex-col gap-3 p-4">
                                    <div className="grid grid-cols-2 gap-2">
                                        <div>
                                            <label className="mb-1 block text-[11px] font-medium uppercase text-gray-400">
                                                Title
                                            </label>
                                            <input
                                                type="text"
                                                value={draft.title}
                                                onChange={(e) => updateDraft(itemId, "title", e.target.value)}
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-2.5 py-1.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                        <div>
                                            <label className="mb-1 block text-[11px] font-medium uppercase text-gray-400">
                                                Badge
                                            </label>
                                            <input
                                                type="text"
                                                value={draft.badge}
                                                onChange={(e) => updateDraft(itemId, "badge", e.target.value)}
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] px-2.5 py-1.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                    </div>

                                    <div>
                                        <label className="mb-1 block text-[11px] font-medium uppercase text-gray-400">
                                            Description
                                        </label>
                                        <textarea
                                            rows={2}
                                            value={draft.description}
                                            onChange={(e) => updateDraft(itemId, "description", e.target.value)}
                                            className="w-full rounded border border-[#3a3a3a] bg-[#222] px-2.5 py-1.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>

                                    <div>
                                        <label className="mb-1 block text-[11px] font-medium uppercase text-gray-400">
                                            Button Link
                                        </label>
                                        <div className="relative">
                                            <Link2
                                                size={13}
                                                className="pointer-events-none absolute left-2.5 top-1/2 -translate-y-1/2 text-gray-500"
                                            />
                                            <input
                                                type="text"
                                                value={draft.link}
                                                onChange={(e) => updateDraft(itemId, "link", e.target.value)}
                                                placeholder="/service?tab=designer or https://..."
                                                className="w-full rounded border border-[#3a3a3a] bg-[#222] py-1.5 pl-7 pr-2.5 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => handleSaveCardDetails(item)}
                                        disabled={!dirty || isBusy}
                                        className="mt-auto inline-flex items-center justify-center gap-1.5 rounded bg-[#C7913E] px-3 py-2 text-xs font-semibold text-black transition hover:bg-[#b07d2f] disabled:cursor-not-allowed disabled:opacity-40"
                                    >
                                        {isBusy ? <Loader className="animate-spin" size={14} /> : <Check size={14} />}
                                        Save Card Details
                                    </button>
                                </div>
                            </div>
                        );
                    })}
                </div>
            )}

            {/* Add New Card Modal */}
            {showAddModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs">
                    <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl border border-[#333] bg-[#1a1a1a] p-6">
                        <div className="mb-4 flex items-center justify-between border-b border-[#333] pb-3">
                            <h3 className="text-lg font-bold text-[#C7913E]">
                                Add Business Opportunity Card
                            </h3>
                            <button
                                type="button"
                                onClick={resetAddModal}
                                className="text-gray-400 hover:text-white"
                            >
                                <X size={20} />
                            </button>
                        </div>

                        <form onSubmit={handleAddCardSubmit} className="space-y-4">
                            <div>
                                <label className="mb-2 block text-xs font-medium uppercase tracking-wider text-gray-400">
                                    Card Image (Croppable 3:4)
                                </label>
                                {newCard.imagePreview ? (
                                    <div className="flex flex-col items-center gap-3 rounded-lg border border-[#333] bg-[#111] p-4">
                                        <img
                                            src={newCard.imagePreview}
                                            alt="Cropped card preview"
                                            className="aspect-[3/4] max-h-60 rounded object-cover"
                                        />
                                        <div className="flex flex-wrap gap-2">
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditorImageSrc(newCard.imagePreview);
                                                    setEditorContext({
                                                        mode: "new-card",
                                                        filename: newCard.imageFile?.name || "opportunity.jpg",
                                                    });
                                                    setEditorOpen(true);
                                                }}
                                                className="inline-flex items-center gap-1.5 rounded border border-[#444] bg-[#222] px-3 py-1.5 text-xs text-white hover:border-[#C7913E]"
                                            >
                                                <Crop size={13} />
                                                Re-crop
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    revokeBlobUrl(newCard.imagePreview);
                                                    setNewCard((prev) => ({
                                                        ...prev,
                                                        imageFile: null,
                                                        imagePreview: null,
                                                    }));
                                                }}
                                                className="inline-flex items-center gap-1.5 rounded border border-red-500/40 bg-red-500/10 px-3 py-1.5 text-xs text-red-400 hover:bg-red-500/20"
                                            >
                                                <Trash2 size={13} />
                                                Remove
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <label className="flex cursor-pointer flex-col items-center justify-center rounded-xl border-2 border-dashed border-[#333] bg-[#121212] p-6 text-center transition hover:border-[#C7913E]/60 hover:bg-[#C7913E]/5">
                                        <Upload size={26} className="mb-2 text-[#C7913E]" />
                                        <span className="text-sm text-[#C7913E]">
                                            Click to upload &amp; crop image
                                        </span>
                                        <span className="mt-1 text-xs text-gray-500">
                                            JPG, PNG, WEBP — cropper opens automatically
                                        </span>
                                        <input
                                            type="file"
                                            accept="image/*"
                                            className="hidden"
                                            onChange={(e) => {
                                                const file = e.target.files?.[0];
                                                e.target.value = "";
                                                if (file) {
                                                    openCropperForNewFile(file, { mode: "new-card" });
                                                }
                                            }}
                                        />
                                    </label>
                                )}
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-400">
                                        Title *
                                    </label>
                                    <input
                                        type="text"
                                        required
                                        value={newCard.title}
                                        onChange={(e) =>
                                            setNewCard((prev) => ({ ...prev, title: e.target.value }))
                                        }
                                        placeholder="e.g. PARTNERS"
                                        className="w-full rounded border border-[#444] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                                <div>
                                    <label className="mb-1 block text-xs font-medium text-gray-400">
                                        Badge
                                    </label>
                                    <input
                                        type="text"
                                        value={newCard.badge}
                                        onChange={(e) =>
                                            setNewCard((prev) => ({ ...prev, badge: e.target.value }))
                                        }
                                        placeholder="e.g. GLOBAL"
                                        className="w-full rounded border border-[#444] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-medium text-gray-400">
                                    Description
                                </label>
                                <textarea
                                    rows={3}
                                    value={newCard.description}
                                    onChange={(e) =>
                                        setNewCard((prev) => ({ ...prev, description: e.target.value }))
                                    }
                                    placeholder="Short description shown on the card"
                                    className="w-full rounded border border-[#444] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                />
                            </div>

                            <div>
                                <label className="mb-1 block text-xs font-medium text-gray-400">
                                    Learn More Link
                                </label>
                                <input
                                    type="text"
                                    value={newCard.link}
                                    onChange={(e) =>
                                        setNewCard((prev) => ({ ...prev, link: e.target.value }))
                                    }
                                    placeholder="/service?tab=designer or https://..."
                                    className="w-full rounded border border-[#444] bg-[#222] px-3 py-2 text-sm text-white focus:border-[#C7913E] focus:outline-none"
                                />
                            </div>

                            <div className="flex justify-end gap-3 pt-2">
                                <button
                                    type="button"
                                    onClick={resetAddModal}
                                    disabled={addingCard}
                                    className="rounded border border-[#444] px-4 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-50"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="submit"
                                    disabled={addingCard}
                                    className="inline-flex items-center gap-2 rounded bg-[#C7913E] px-5 py-2 text-sm font-semibold text-black hover:bg-[#b07d2f] disabled:opacity-50"
                                >
                                    {addingCard ? <Loader className="animate-spin" size={16} /> : <Plus size={16} />}
                                    Add Card
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}

            {/* Delete Card Confirmation */}
            {deleteCardTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4">
                    <div className="w-full max-w-sm rounded-lg border border-[#333] bg-[#1a1a1a] p-6">
                        <h3 className="mb-2 text-lg font-bold text-white">
                            Delete &ldquo;{deleteCardTarget.title}&rdquo;?
                        </h3>
                        <p className="mb-6 text-sm text-gray-400">
                            This card and its custom uploaded image will be removed from the landing page immediately.
                        </p>
                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setDeleteCardTarget(null)}
                                disabled={deletingCard}
                                className="rounded border border-[#444] px-4 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleDeleteCard}
                                disabled={deletingCard}
                                className="inline-flex items-center gap-2 rounded bg-red-600 px-4 py-2 text-sm font-medium text-white hover:bg-red-700 disabled:opacity-50"
                            >
                                {deletingCard ? <Loader className="animate-spin" size={16} /> : <Trash2 size={16} />}
                                Delete Card
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default BusinessOpportunitiesManager;
