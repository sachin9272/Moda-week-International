import React, { useEffect, useRef, useState } from "react";
import axios from "axios";
import { toast } from "react-hot-toast";
import { Check, HeartHandshake, Image as ImageIcon, Link2, Loader, Trash2, Upload, X } from "lucide-react";
import { baseURL } from "../config/api";
import { compressImageIfNeeded } from "../utils/imageCompression";

const validImageTypes = ["image/jpeg", "image/png", "image/webp", "image/gif", "image/avif", "image/svg+xml"];
const MAX_FILES_PER_UPLOAD = 20;

/**
 * Manages the logos shown in the "CHARITIES WE SUPPORT" section of the landing page.
 * Uploads and deletions are saved immediately and only affect the charity logos.
 */
const CharityLogosManager = () => {
    const [logos, setLogos] = useState([]);
    const [loading, setLoading] = useState(true);
    const [pendingFiles, setPendingFiles] = useState([]);
    const [uploading, setUploading] = useState(false);
    const [deleteTarget, setDeleteTarget] = useState(null);
    const [deleting, setDeleting] = useState(false);
    // Editable link values for saved logos, keyed by logo _id
    const [linkDrafts, setLinkDrafts] = useState({});
    const [savingLinkId, setSavingLinkId] = useState(null);

    // Replace logo list and reset link drafts to the saved values
    const applyLogos = (list) => {
        const safeList = Array.isArray(list) ? list : [];
        setLogos(safeList);
        setLinkDrafts(Object.fromEntries(safeList.map((logo) => [logo._id, logo.link || ""])));
    };

    const fetchLogos = async () => {
        try {
            const response = await axios.get(`${baseURL}/api/landing-page`);
            applyLogos(response.data?.charitiesSection?.logos);
        } catch (error) {
            console.error("Error fetching charity logos:", error);
            toast.error("Failed to load charity logos");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchLogos();
    }, []);

    // Keep a ref of pending previews so they can be revoked on unmount
    const pendingRef = useRef([]);
    useEffect(() => {
        pendingRef.current = pendingFiles;
    }, [pendingFiles]);
    useEffect(() => {
        return () => pendingRef.current.forEach((item) => URL.revokeObjectURL(item.preview));
    }, []);

    const clearPendingFiles = () => {
        pendingFiles.forEach((item) => URL.revokeObjectURL(item.preview));
        setPendingFiles([]);
    };

    const handleFilesSelected = async (fileList) => {
        const files = Array.from(fileList || []);
        if (files.length === 0) return;

        const validFiles = files.filter((file) => validImageTypes.includes(file.type));
        if (validFiles.length !== files.length) {
            toast.error("Some files were skipped because they are not valid images");
        }

        const room = MAX_FILES_PER_UPLOAD - pendingFiles.length;
        if (validFiles.length > room) {
            toast.error(`You can upload up to ${MAX_FILES_PER_UPLOAD} logos at a time`);
        }

        const accepted = validFiles.slice(0, Math.max(room, 0));
        const optimized = await Promise.all(
            accepted.map(async (file) => {
                const optimizedFile = file.type === "image/svg+xml" ? file : await compressImageIfNeeded(file);
                return { file: optimizedFile, preview: URL.createObjectURL(optimizedFile), link: "" };
            })
        );

        setPendingFiles((prev) => [...prev, ...optimized]);
    };

    const removePendingFile = (index) => {
        URL.revokeObjectURL(pendingFiles[index]?.preview);
        setPendingFiles((prev) => prev.filter((_, i) => i !== index));
    };

    const updatePendingLink = (index, value) => {
        setPendingFiles((prev) => prev.map((item, i) => (i === index ? { ...item, link: value } : item)));
    };

    const handleSaveLink = async (logo) => {
        setSavingLinkId(logo._id);
        try {
            const response = await axios.patch(`${baseURL}/api/landing-page/charity-logos/${logo._id}`, {
                link: linkDrafts[logo._id] || "",
            });
            applyLogos(response.data?.page?.charitiesSection?.logos);
            toast.success("Logo link updated");
        } catch (error) {
            console.error("Error updating charity logo link:", error);
            toast.error(error.response?.data?.message || "Failed to update logo link");
        } finally {
            setSavingLinkId(null);
        }
    };

    const handleUpload = async () => {
        if (pendingFiles.length === 0) return;
        setUploading(true);

        const formData = new FormData();
        formData.append("links", JSON.stringify(pendingFiles.map((item) => item.link.trim())));
        pendingFiles.forEach((item) => formData.append("charityLogos", item.file));

        try {
            const response = await axios.post(`${baseURL}/api/landing-page/charity-logos`, formData);
            applyLogos(response.data?.page?.charitiesSection?.logos);
            clearPendingFiles();
            toast.success("Charity logos uploaded successfully");
        } catch (error) {
            console.error("Error uploading charity logos:", error);
            toast.error(error.response?.data?.message || "Failed to upload charity logos");
        } finally {
            setUploading(false);
        }
    };

    const handleDelete = async () => {
        if (!deleteTarget?._id) return;
        setDeleting(true);

        try {
            const response = await axios.delete(`${baseURL}/api/landing-page/charity-logos/${deleteTarget._id}`);
            applyLogos(response.data?.page?.charitiesSection?.logos);
            toast.success("Charity logo deleted");
            setDeleteTarget(null);
        } catch (error) {
            console.error("Error deleting charity logo:", error);
            toast.error(error.response?.data?.message || "Failed to delete charity logo");
        } finally {
            setDeleting(false);
        }
    };

    return (
        <div className="mt-8 rounded-lg border border-[#333] bg-[#1a1a1a] p-6">
            <div className="mb-6 flex flex-col gap-1 border-b border-[#333] pb-3">
                <div className="flex items-center gap-3">
                    <HeartHandshake size={20} className="text-[#C7913E]" />
                    <h2 className="text-xl font-bold text-[#C7913E]">Charities We Support — Logos</h2>
                </div>
                <p className="text-sm text-gray-400">
                    Logos shown in a single line in the "Charities We Support" section. Add an optional link to each logo — visitors are taken there when they click it. Uploads, link changes (✓) and deletions are saved immediately.
                </p>
            </div>

            {/* Current logos */}
            <div className="mb-8">
                <label className="mb-3 block text-sm font-medium text-gray-400">
                    Current Logos ({logos.length})
                </label>

                {loading ? (
                    <div className="flex h-32 items-center justify-center">
                        <div className="h-8 w-8 animate-spin rounded-full border-4 border-[#C7913E] border-t-transparent"></div>
                    </div>
                ) : logos.length === 0 ? (
                    <div className="flex h-32 w-full flex-col items-center justify-center rounded-xl border border-dashed border-[#444] bg-[#0f0f0f] text-neutral-500">
                        <ImageIcon size={28} className="mb-2 opacity-60" />
                        <p className="text-sm">No charity logos uploaded yet</p>
                    </div>
                ) : (
                    <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                        {logos.map((logo) => {
                            const draft = linkDrafts[logo._id] ?? "";
                            const isDirty = draft.trim() !== (logo.link || "");
                            const isSaving = savingLinkId === logo._id;
                            return (
                                <div key={logo._id} className="flex flex-col gap-2">
                                    <div className="relative flex h-32 items-center justify-center rounded-xl border border-[#333] bg-white p-4">
                                        <img
                                            src={logo.url}
                                            alt={logo.name || "Charity logo"}
                                            className="max-h-full max-w-full object-contain"
                                        />
                                        <button
                                            type="button"
                                            onClick={() => setDeleteTarget(logo)}
                                            className="absolute right-2 top-2 rounded-full bg-red-500 p-1.5 text-white opacity-90 transition-colors hover:bg-red-600"
                                            title="Delete logo"
                                        >
                                            <Trash2 size={14} />
                                        </button>
                                    </div>
                                    <div className="flex items-center gap-1.5">
                                        <div className="relative flex-1">
                                            <Link2 size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-gray-500" />
                                            <input
                                                type="text"
                                                value={draft}
                                                onChange={(e) =>
                                                    setLinkDrafts((prev) => ({ ...prev, [logo._id]: e.target.value }))
                                                }
                                                placeholder="https://charity-website.org"
                                                className="w-full rounded border border-[#444] bg-[#222] py-1.5 pl-7 pr-2 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                            />
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleSaveLink(logo)}
                                            disabled={!isDirty || isSaving}
                                            className="flex items-center rounded bg-[#C7913E] p-1.5 text-black transition-colors hover:bg-[#b07d2f] disabled:cursor-not-allowed disabled:opacity-40"
                                            title="Save link"
                                        >
                                            {isSaving ? <Loader className="animate-spin" size={14} /> : <Check size={14} />}
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                )}
            </div>

            {/* Upload new logos */}
            <div className="space-y-4">
                <label className="block text-sm font-medium text-gray-400">Add New Logos</label>

                <div className="relative cursor-pointer rounded-xl border-2 border-dashed border-[#2a2a2a] p-4 text-center transition-colors hover:border-[#C7913E]/50 hover:bg-[#C7913E]/5">
                    <input
                        type="file"
                        accept="image/*"
                        multiple
                        className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
                        onChange={(e) => {
                            handleFilesSelected(e.target.files);
                            e.target.value = "";
                        }}
                    />
                    <div className="py-4 text-[#C7913E]">
                        <Upload className="mx-auto mb-2" size={28} />
                        <span className="text-sm">Click to select one or more logo images</span>
                        <p className="mt-1 text-xs text-gray-500">
                            Transparent PNG / SVG recommended. Up to {MAX_FILES_PER_UPLOAD} images per upload.
                        </p>
                    </div>
                </div>

                {pendingFiles.length > 0 && (
                    <>
                        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-5">
                            {pendingFiles.map((item, index) => (
                                <div key={item.preview} className="flex flex-col gap-2">
                                    <div className="relative flex h-32 items-center justify-center rounded-xl border-2 border-[#C7913E] bg-white p-4">
                                        <img src={item.preview} alt="New logo preview" className="max-h-full max-w-full object-contain" />
                                        <button
                                            type="button"
                                            onClick={() => removePendingFile(index)}
                                            className="absolute right-2 top-2 rounded-full bg-neutral-800 p-1.5 text-white transition-colors hover:bg-neutral-700"
                                            title="Remove from upload"
                                        >
                                            <X size={14} />
                                        </button>
                                    </div>
                                    <div className="relative">
                                        <Link2 size={14} className="pointer-events-none absolute left-2 top-1/2 -translate-y-1/2 text-gray-500" />
                                        <input
                                            type="text"
                                            value={item.link}
                                            onChange={(e) => updatePendingLink(index, e.target.value)}
                                            placeholder="Link (optional)"
                                            className="w-full rounded border border-[#444] bg-[#222] py-1.5 pl-7 pr-2 text-xs text-white focus:border-[#C7913E] focus:outline-none"
                                        />
                                    </div>
                                </div>
                            ))}
                        </div>

                        <div className="flex flex-wrap gap-3">
                            <button
                                type="button"
                                onClick={handleUpload}
                                disabled={uploading}
                                className="flex items-center gap-2 rounded bg-[#C7913E] px-5 py-2.5 text-sm font-medium text-black transition-colors hover:bg-[#b07d2f] disabled:opacity-50"
                            >
                                {uploading ? <Loader className="animate-spin" size={16} /> : <Upload size={16} />}
                                Upload {pendingFiles.length} Logo{pendingFiles.length > 1 ? "s" : ""}
                            </button>
                            <button
                                type="button"
                                onClick={clearPendingFiles}
                                disabled={uploading}
                                className="rounded border border-[#444] px-5 py-2.5 text-sm text-gray-300 transition-colors hover:bg-white/5 disabled:opacity-50"
                            >
                                Clear Selection
                            </button>
                        </div>
                    </>
                )}
            </div>

            {/* Delete confirmation */}
            {deleteTarget && (
                <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
                    <div className="w-full max-w-sm rounded-lg border border-[#333] bg-[#1a1a1a] p-6">
                        <h3 className="mb-2 text-lg font-bold text-white">Delete this logo?</h3>
                        <p className="mb-4 text-sm text-gray-400">It will be removed from the landing page immediately.</p>
                        <div className="mb-6 flex h-28 items-center justify-center rounded-lg bg-white p-3">
                            <img src={deleteTarget.url} alt={deleteTarget.name || "Charity logo"} className="max-h-full max-w-full object-contain" />
                        </div>
                        <div className="flex justify-end gap-3">
                            <button
                                type="button"
                                onClick={() => setDeleteTarget(null)}
                                disabled={deleting}
                                className="rounded border border-[#444] px-4 py-2 text-sm text-gray-300 hover:bg-white/5 disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="button"
                                onClick={handleDelete}
                                disabled={deleting}
                                className="flex items-center gap-2 rounded bg-red-500 px-4 py-2 text-sm text-white hover:bg-red-600 disabled:opacity-50"
                            >
                                {deleting ? <Loader className="animate-spin" size={16} /> : <Trash2 size={16} />}
                                Delete
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CharityLogosManager;
