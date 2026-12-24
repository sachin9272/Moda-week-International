import Event from '../models/eventModel.js';
import UpcomingEvent from '../models/upcomingEventModel.js';
import { deleteS3Asset } from '../utils/s3Helper.js';
import slugify from 'slugify';
import { parseEventEndDate } from '../utils/eventDateHelper.js';

const getSharedUpcomingAssetPublicIds = async () => {
    const shared = new Set();
    try {
        const upcomingDocs = await UpcomingEvent.find(
            {},
            {
                'coverImage.publicId': 1,
                'ticketBannerImage.publicId': 1,
                'descriptionSection.image.publicId': 1,
                'videoSection.publicId': 1,
                'collections.images.publicId': 1,
                'collections.designerImage.publicId': 1
            }
        ).lean();
        upcomingDocs.forEach(doc => {
            if (doc?.coverImage?.publicId) shared.add(doc.coverImage.publicId);
            if (doc?.ticketBannerImage?.publicId) shared.add(doc.ticketBannerImage.publicId);
            if (doc?.descriptionSection?.image?.publicId) shared.add(doc.descriptionSection.image.publicId);
            if (doc?.videoSection?.publicId) shared.add(doc.videoSection.publicId);
            (doc.collections || []).forEach(uCol => {
                if (uCol?.designerImage?.publicId) shared.add(uCol.designerImage.publicId);
                (uCol?.images || []).forEach(uImg => {
                    if (uImg?.publicId) shared.add(uImg.publicId);
                });
            });
        });
    } catch (e) {
        console.error("Error checking shared UpcomingEvent assets:", e);
    }
    return shared;
};

const normalizeCollectionDay = (collection = {}) => {
    const normalizedDay = collection.day === 'custom'
        ? 'custom'
        : (['1', '2', '3', '4', '5'].includes(String(collection.day || '')) ? String(collection.day) : undefined);

    return {
        ...collection,
        day: normalizedDay,
        dayLabel: normalizedDay === 'custom' ? (collection.dayLabel || '').trim() : ''
    };
};

export const createEvent = async (req, res) => {
    try {
        const { city, eventName, date, eventType, heroLayout, status } = req.body;

        let collections = [];
        if (req.body.collections) {
            try {
                collections = JSON.parse(req.body.collections);
            } catch (e) {
                console.error("Error parsing collections JSON:", e);
            }
        }



        let descriptionSection = { isVisible: false };
        if (req.body.descriptionSection) {
            try {
                descriptionSection = JSON.parse(req.body.descriptionSection);
            } catch (e) {
                console.error("Error parsing descriptionSection JSON:", e);
            }
        }

        const files = req.files || [];


        // Helper to get file object
        const getFile = (fieldname) => {
            const file = files.find(f => f.fieldname === fieldname);
            return file ? { url: file.location, publicId: file.key } : null;
        };

        const thumbnail = getFile('thumbnail');



        const descriptionSectionImage = getFile('descriptionSectionImage');



        if (descriptionSectionImage) {
            descriptionSection.image = descriptionSectionImage;
        }

        // Ensure imageSize defaults to medium if not present, and is included
        descriptionSection.imageSize = descriptionSection.imageSize || 'medium';



        // Handle Video Section
        const videoSectionFile = getFile('videoSectionFile');
        let videoSection = { type: 'youtube', isVisible: true, url: '' };
        if (req.body.videoSection) {
            try {
                const parsed = JSON.parse(req.body.videoSection);
                videoSection = { ...videoSection, ...parsed };
            } catch (e) {
                console.error("Error parsing videoSection JSON:", e);
            }
        }

        if (videoSection.type === 'upload' && videoSectionFile) {
            videoSection.url = videoSectionFile.url;
            videoSection.publicId = videoSectionFile.publicId;
        } else if (videoSection.type === 'youtube') {
            videoSection.publicId = undefined;
        }

        const collectionsWithImages = collections.map((col, index) => {
            const colFiles = files.filter(f => f.fieldname === `collectionImages_${index}`);
            const newImages = colFiles.map(f => ({ url: f.location, publicId: f.key }));

            const designerImageFile = files.find(f => f.fieldname === `collectionDesignerImage_${index}`);
            let designerImage = null;
            if (designerImageFile) {
                designerImage = { url: designerImageFile.location, publicId: designerImageFile.key };
            } else if (typeof col.designerImage === 'string' && col.designerImage) {
                designerImage = { url: col.designerImage };
            } else if (col.designerImage && col.designerImage.url) {
                designerImage = { url: col.designerImage.url, publicId: col.designerImage.publicId };
            }

            return {
                ...normalizeCollectionDay(col),
                description: col.description,
                images: newImages,
                designerImage,
                gridAspectRatio: col.gridAspectRatio || 'portrait'
            };
        });

        // Map Ticket Images
        let ticketsWithImages = [];
        if (req.body.tickets) {
            let parsedTickets = [];
            try {
                parsedTickets = JSON.parse(req.body.tickets);
            } catch (e) {
                console.error("Error parsing tickets", e);
            }

            ticketsWithImages = parsedTickets.map((ticket, index) => {
                const ticketFile = files.find(f => f.fieldname === `ticketImage_${index}`);
                return {
                    ...ticket,
                    image: ticketFile ? { url: ticketFile.location, publicId: ticketFile.key } : null
                };
            });
        }

        // Map Partners
        let partnersWithImages = [];
        if (req.body.partners) {
            let parsedPartners = [];
            try {
                parsedPartners = JSON.parse(req.body.partners);
            } catch (e) {
                console.error("Error parsing partners", e);
            }

            partnersWithImages = parsedPartners.map((partner, index) => {
                const partnerFile = files.find(f => f.fieldname === `partnerImage_${index}`);
                return {
                    url: partnerFile ? partnerFile.location : null,
                    publicId: partnerFile ? partnerFile.key : null
                };
            }).filter(p => p.url); // Only keep if image exists
        }

        const newEvent = new Event({
            city,
            eventName,
            slug: slugify(eventName, { lower: true, strict: true }),
            date,
            eventType: eventType || 'upcoming',
            thumbnail: thumbnail, // Now an object

            heroLayout: heroLayout || 'split',
            collections: collectionsWithImages,
            descriptionSection,
            videoSection,
            hasTickets: req.body.hasTickets === 'true',
            tickets: ticketsWithImages,
            partners: partnersWithImages,
            status: status || 'draft'
        });

        const savedEvent = await newEvent.save();
        res.status(201).json(savedEvent);
    } catch (error) {
        console.error("Error creating event:", error);
        // If error, we should ideally delete uploaded files from cloudinary to avoid orphans.
        // For now, simple error response.
        res.status(500).json({ message: "Failed to create event", error: error.message });
    }
};



// Update an event
export const updateEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const { city, eventName, date, eventType, heroLayout, status } = req.body;

        const event = await Event.findById(id);
        if (!event) {
            return res.status(404).json({ message: "Event not found" });
        }


        // Normalize legacy string data for thumbnail/headerVideo to prevent validation errors
        if (event.thumbnail && typeof event.thumbnail === 'string') {
            const url = event.thumbnail;
            let publicId = undefined;
            try {
                const parts = url.split('/upload/');
                if (parts.length > 1) {
                    const withoutVersion = parts[1].replace(/^v\d+\//, '');
                    publicId = withoutVersion.substring(0, withoutVersion.lastIndexOf('.'));
                }
            } catch (e) { }
            event.thumbnail = { url, publicId };
        }



        const files = req.files || [];


        const getFile = (fieldname) => {
            const file = files.find(f => f.fieldname === fieldname);
            return file ? { url: file.location, publicId: file.key } : null;
        };

        // Helper to reconstruct url from character map object
        const getSafeImage = (img) => {
            if (!img) return null;

            // Convert Mongoose doc to plain object if needed
            let plainImg = img;
            if (img.toObject && typeof img.toObject === 'function') {
                plainImg = img.toObject();
            }

            if (!plainImg) return null;

            // If it's a proper object with url
            if (plainImg.url && typeof plainImg.url === 'string') return plainImg;

            // If it's the corrupted character map (numeric keys)
            // We check if it has keys "0", "1", "2"...
            if (typeof plainImg === 'object' && '0' in plainImg && '1' in plainImg) {
                // Reconstruct string
                try {
                    const sortedKeys = Object.keys(plainImg).filter(k => !isNaN(k)).sort((a, b) => parseInt(a) - parseInt(b));
                    const url = sortedKeys.map(k => plainImg[k]).join('');

                    const parts = url.split('/upload/');
                    let publicId = undefined;
                    if (parts.length > 1) {
                        const afterUpload = parts[1];
                        // remove version if present (v123123/)
                        const withoutVersion = afterUpload.replace(/^v\d+\//, '');
                        // remove extension
                        publicId = withoutVersion.substring(0, withoutVersion.lastIndexOf('.'));
                    }

                    return { url, publicId };
                } catch (e) {
                    console.error("Failed to reconstruct corrupted image", e);
                    return null;
                }
            }
            return null;
        };

        // 1. Identify kept images to avoid deletion
        const hasCollectionsField = req.body.collections !== undefined;
        const keptImageUrls = new Set();

        let incomingCollections = [];
        if (hasCollectionsField) {
            try {
                const parsedCollections = JSON.parse(req.body.collections);
                if (!Array.isArray(parsedCollections)) {
                    return res.status(400).json({ message: "Invalid collections format: expected an array" });
                }
                incomingCollections = parsedCollections;
                // Collect all kept URLs (support both string URLs and { url } objects)
                incomingCollections.forEach(c => {
                    if (c && Array.isArray(c.images)) {
                        c.images.forEach(imgEntry => {
                            const url = typeof imgEntry === 'string' ? imgEntry : imgEntry?.url;
                            if (url && typeof url === 'string') keptImageUrls.add(url);
                        });
                    }
                    // Also check for kept designerImage
                    if (c && c.designerImage) {
                        const diUrl = typeof c.designerImage === 'string' ? c.designerImage : c.designerImage?.url;
                        if (diUrl && typeof diUrl === 'string') keptImageUrls.add(diUrl);
                    }
                });
            } catch (e) {
                console.error("Error parsing collections JSON:", e);
                return res.status(400).json({ message: "Invalid collections JSON; aborting update to prevent data loss" });
            }
        }

        let incomingTickets = [];
        if (req.body.tickets) {
            try {
                incomingTickets = JSON.parse(req.body.tickets);
                incomingTickets.forEach(t => {
                    if (t.image && typeof t.image === 'string') keptImageUrls.add(t.image);
                    // Note: Frontend sends string if keeping, but object structure might differ. 
                    // Usually frontend just sends the URL string if it's an existing image.
                    // If t.image is an object {url...}, we need to extract url. check logic.
                    // EditEvent sends: image: ticketFile ? ... : ticket.image. 
                    // If ticket.image was an object {url, publicId}, it sends that object?
                    // Frontend 'EditEvent' for tickets handles images? 
                    // Looking at EditEvent logic (not fully visible but implied): usually it sends back what it got.
                    // If we change model to Object, 'ticket.image' is Object. 
                    // We need to handle this:
                    if (t.image && t.image.url) keptImageUrls.add(t.image.url);
                });
            } catch (e) { }
        }

        // 2. Handle Thumbnail
        const thumbnailFile = getFile('thumbnail');
        if (thumbnailFile) {
            // New uploaded, delete old
            if (event.thumbnail && event.thumbnail.publicId) {
                await deleteS3Asset(event.thumbnail.publicId, 'image');
            }
            event.thumbnail = thumbnailFile;
        } else if (req.body.removeThumbnail === 'true') {
            if (event.thumbnail && event.thumbnail.publicId) {
                await deleteS3Asset(event.thumbnail.publicId, 'image');
            }
            event.thumbnail = null;
        }





        // 4. Handle Collections (only modify when collections field was provided)
        if (hasCollectionsField) {
            // Collect publicIds still referenced by UpcomingEvent documents so we never delete shared S3 assets
            const upcomingAssetPublicIds = await getSharedUpcomingAssetPublicIds();

            if (event.collections) {
                for (const col of event.collections) {
                    if (!col) continue;
                    // Delete removed collection images (skip assets shared with UpcomingEvent)
                    if (col.images) {
                        for (const img of col.images) {
                            if (img && img.url && !keptImageUrls.has(img.url) && img.publicId && !upcomingAssetPublicIds.has(img.publicId)) {
                                await deleteS3Asset(img.publicId, 'image');
                            }
                        }
                    }
                    // Delete removed designerImage (skip assets shared with UpcomingEvent)
                    if (col.designerImage && col.designerImage.publicId) {
                        const diUrl = col.designerImage.url;
                        if (diUrl && !keptImageUrls.has(diUrl) && !upcomingAssetPublicIds.has(col.designerImage.publicId)) {
                            await deleteS3Asset(col.designerImage.publicId, 'image');
                        }
                    }
                }
            }

            // Reconstruct Collections
            const newCollections = incomingCollections.map((col, index) => {
                const colFiles = files.filter(f => f.fieldname === `collectionImages_${index}`);
                const newImagesParts = colFiles.map(f => ({ url: f.location, publicId: f.key }));

                // Handle Designer Image
                const designerImageFile = files.find(f => f.fieldname === `collectionDesignerImage_${index}`);
                let designerImage = null;

                if (designerImageFile) {
                    // New file uploaded
                    designerImage = { url: designerImageFile.location, publicId: designerImageFile.key };
                } else {
                    const diUrl = typeof col.designerImage === 'string'
                        ? col.designerImage
                        : (col.designerImage?.url || null);

                    if (diUrl && typeof diUrl === 'string') {
                        // Find matching old designer image to preserve publicId
                        let foundDI = null;
                        if (event.collections) {
                            event.collections.forEach(oldCol => {
                                if (!oldCol) return;
                                const safeDI = getSafeImage(oldCol.designerImage);
                                if (safeDI && safeDI.url === diUrl) {
                                    foundDI = safeDI;
                                }
                            });
                        }
                        // Preserve URL even if it came from a fallback source (e.g. UpcomingEvent or FashionDesigner)
                        designerImage = foundDI || (typeof col.designerImage === 'object' && col.designerImage.url
                            ? { url: col.designerImage.url, publicId: col.designerImage.publicId }
                            : { url: diUrl });
                    }
                }

                // Existing images
                const existingImagesObjects = [];
                if (Array.isArray(col.images)) {
                    col.images.forEach(imgEntry => {
                        const urlStr = typeof imgEntry === 'string' ? imgEntry : imgEntry?.url;
                        if (!urlStr || typeof urlStr !== 'string') return;

                        let found = null;
                        if (event.collections) {
                            event.collections.forEach(oldCol => {
                                if (!oldCol || !oldCol.images) return;
                                const match = oldCol.images.find(oldImg => {
                                    const safeImg = getSafeImage(oldImg);
                                    return safeImg && safeImg.url === urlStr;
                                });
                                if (match) {
                                    found = getSafeImage(match);
                                }
                            });
                        }
                        if (found) {
                            existingImagesObjects.push(found);
                        } else {
                            // Preserve valid URL even if not previously stored in event.collections
                            existingImagesObjects.push(
                                typeof imgEntry === 'object' && imgEntry.url
                                    ? { url: imgEntry.url, publicId: imgEntry.publicId }
                                    : { url: urlStr }
                            );
                        }
                    });
                }

                const normalizedDay = normalizeCollectionDay(col);
                return {
                    title: col.title,
                    subtitle: col.subtitle,
                    description: col.description,
                    designerId: col.designerId,
                    layout: col.layout,
                    designerImage,
                    gridAspectRatio: col.gridAspectRatio || 'portrait',
                    day: normalizedDay.day,
                    dayLabel: normalizedDay.dayLabel,
                    images: [...existingImagesObjects, ...newImagesParts]
                };
            });

            event.collections = newCollections;
        }




        // 5.5 Handle Description Section
        const descriptionSectionFile = getFile('descriptionSectionImage');
        let descriptionSection = { isVisible: false };
        if (req.body.descriptionSection) descriptionSection = JSON.parse(req.body.descriptionSection);



        // If new file
        if (descriptionSectionFile) {

            if (event.descriptionSection?.image?.publicId) await deleteS3Asset(event.descriptionSection.image.publicId, 'image');
            descriptionSection.image = descriptionSectionFile;
        } else {
            if (descriptionSection.removeImage) {
                if (event.descriptionSection?.image?.publicId) {
                    await deleteS3Asset(event.descriptionSection.image.publicId, 'image');
                }
                descriptionSection.image = undefined;
            } else

            // If keeping existing
            if (descriptionSection.image && typeof descriptionSection.image === 'string') {


                if (event.descriptionSection?.image?.url === descriptionSection.image) {
                    descriptionSection.image = event.descriptionSection.image; // Keep the object
                } else {
                    descriptionSection.image = { url: descriptionSection.image };
                    try {
                        const parts = descriptionSection.image.url.split('/upload/');
                        if (parts.length > 1) {
                            const withoutVersion = parts[1].replace(/^v\d+\//, '');
                            descriptionSection.image.publicId = withoutVersion.substring(0, withoutVersion.lastIndexOf('.'));
                        }
                    } catch (e) { }
                }
            } else if (!descriptionSection.image && event.descriptionSection?.image) {
                // Fallback: If no image sent in JSON and no new file, keep existing image
                // Fallback: If no image sent in JSON and no new file, keep existing image

                // STRICT CHECK: Only preserve if it has a URL
                if (event.descriptionSection.image && event.descriptionSection.image.url) {
                    descriptionSection.image = {
                        url: event.descriptionSection.image.url,
                        publicId: event.descriptionSection.image.publicId
                    };

                } else {

                    descriptionSection.image = undefined;
                }
            } else {

                descriptionSection.image = undefined;
            }
        }

        // Final sanity check before saving (to fix any lingering empty objects)
        if (descriptionSection.image && !descriptionSection.image.url && !descriptionSection.image.publicId) {

            descriptionSection.image = undefined;
        }


        if (!event.descriptionSection) event.descriptionSection = {};
        event.descriptionSection.title = descriptionSection.title;
        event.descriptionSection.text = descriptionSection.text;
        event.descriptionSection.credits = descriptionSection.credits;
        event.descriptionSection.isVisible = descriptionSection.isVisible;
        event.descriptionSection.imageSize = descriptionSection.imageSize || 'medium';

        if (descriptionSection.image && descriptionSection.image.url) {
            // Explicitly create a new object to ensure Mongoose treats it as a change
            event.descriptionSection.image = {
                url: descriptionSection.image.url,
                publicId: descriptionSection.image.publicId
            };
        } else {
            event.descriptionSection.image = undefined;
        }

        event.markModified('descriptionSection');
        event.markModified('descriptionSection.image'); // Explicitly mark image as modified


        // 5.6 Handle Video Section
        const videoSectionFile = getFile('videoSectionFile');
        let incomingVideoSection = { type: 'youtube', isVisible: true };
        if (req.body.videoSection) {
            try {
                incomingVideoSection = JSON.parse(req.body.videoSection);
            } catch (e) { }
        }

        // Initialize if not present
        if (!event.videoSection) event.videoSection = {};

        // Prepare new state
        event.videoSection.type = incomingVideoSection.type || 'youtube';
        event.videoSection.title = incomingVideoSection.title || '';
        event.videoSection.isVisible = incomingVideoSection.isVisible;

        if (event.videoSection.type === 'upload') {
            if (videoSectionFile) {
                // New file uploaded
                // Delete old if exists and was upload
                if (event.videoSection.publicId) {
                    await deleteS3Asset(event.videoSection.publicId, 'video');
                }
                event.videoSection.url = videoSectionFile.url;
                event.videoSection.publicId = videoSectionFile.publicId;
            } else {
                // No new file. Check if keeping existing.
                // If existing was youtube or didn't exist, and no file -> issue
                if (!event.videoSection.url && !incomingVideoSection.url) {
                    // Fallback or error? Just leave empty.
                }
                // If preserving existing upload, url is already there in event.videoSection.
                // But incoming might have the url string.
            }
        } else {
            // YouTube
            // If previously upload, delete asset
            if (event.videoSection.publicId) {
                await deleteS3Asset(event.videoSection.publicId, 'video');
                event.videoSection.publicId = undefined;
            }
            event.videoSection.url = incomingVideoSection.url;
        }
        event.markModified('videoSection');


        // 6. Handle Tickets
        // (Simplified: Delete old tickets if not kept? Logic similar to collections but simpler list)
        // For ticket updates, if new file is uploaded, we replace.
        // If removed... tickets list is replaced.

        // Check removed tickets
        if (event.tickets) {
            event.tickets.forEach(ticket => {
                if (ticket && ticket.image && ticket.image.url && ticket.image.publicId) {
                    // Check if url is kept
                    // It's checked via `keptImageUrls` gathered from `incomingTickets`?
                    // Wait, incomingTickets logic above added to `keptImageUrls`.
                    if (!keptImageUrls.has(ticket.image.url)) {
                        deleteS3Asset(ticket.image.publicId, 'image');
                    }
                }
            });
        }

        // Reconstruct tickets
        const newTickets = incomingTickets.map((ticket, index) => {
            const ticketFile = files.find(f => f.fieldname === `ticketImage_${index}`);
            if (ticketFile) {
                return { image: { url: ticketFile.location, publicId: ticketFile.key } };
            } else {
                // Existing. URL string passed?
                // Find original object
                let found = event.tickets ? event.tickets.find(t => t && (t.image && t.image.url === ticket.image || t.image === ticket.image)) : null;
                // If frontend sent object? handled. If string? found.
                if (ticket.image && typeof ticket.image === 'object' && ticket.image.url) {
                    // Frontend sent the object back?
                    return ticket;
                }
                return found || { image: null };
            }
        });
        event.tickets = newTickets;

        // 7. Handle Partners
        const keptPartnerUrls = new Set();
        let incomingPartners = [];
        if (req.body.partners) {
            try {
                incomingPartners = JSON.parse(req.body.partners);
                incomingPartners.forEach(s => {
                    if (s.url && typeof s.url === 'string') keptPartnerUrls.add(s.url);
                });
            } catch (e) { }
        }

        // Delete removed partner images
        if (event.partners) {
            event.partners.forEach(partner => {
                if (partner.publicId && !keptPartnerUrls.has(partner.url)) {
                    deleteS3Asset(partner.publicId, 'image');
                }
            });
        }

        // Reconstruct partners
        const newPartners = incomingPartners.map((partner, index) => {
            const partnerFile = files.find(f => f.fieldname === `partnerImage_${index}`);
            if (partnerFile) {
                return { url: partnerFile.location, publicId: partnerFile.key };
            } else {
                // Existing
                if (partner.url && typeof partner.url === 'string') {
                    // Try to find original to get publicId
                    const found = event.partners ? event.partners.find(s => s.url === partner.url) : null;
                    return found || { url: partner.url, publicId: undefined }; // Fallback
                }
                return null;
            }
        }).filter(s => s); // Filter nulls
        event.partners = newPartners;


        // Basic fields
        if (city) event.city = city;
        if (eventName) {
            event.eventName = eventName;
            if (!event.slug) {
                event.slug = slugify(eventName, { lower: true, strict: true });
            }
        }
        if (date) event.date = date;
        if (eventType) event.eventType = eventType;
        if (heroLayout) event.heroLayout = heroLayout;
        if (status) event.status = status;

        if (req.body.hasTickets !== undefined) event.hasTickets = req.body.hasTickets === 'true';

        const updatedEvent = await event.save({ validateBeforeSave: false });

        res.status(200).json(updatedEvent);

    } catch (error) {
        console.error("Error updating event:", error);
        res.status(500).json({ message: "Failed to update event", error: error.message });
    }
};

// Update event status
export const updateEventStatus = async (req, res) => {
    try {
        const { id } = req.params;
        const { status } = req.body;

        if (!['draft', 'published'].includes(status)) {
            return res.status(400).json({ message: "Invalid status" });
        }

        const event = await Event.findByIdAndUpdate(
            id,
            { status },
            { new: true }
        );

        if (!event) {
            return res.status(404).json({ message: "Event not found" });
        }

        res.status(200).json(event);
    } catch (error) {
        console.error("Error updating event status:", error);
        res.status(500).json({ message: "Failed to update event status", error: error.message });
    }
};

// Delete an event
export const deleteEvent = async (req, res) => {
    try {
        const { id } = req.params;
        const event = await Event.findById(id);

        if (!event) {
            return res.status(404).json({ message: "Event not found" });
        }

        // Delete all assets (skip any S3 asset still referenced by an UpcomingEvent)
        const upcomingAssetPublicIds = await getSharedUpcomingAssetPublicIds();
        const safeDeleteShared = async (publicId, type = 'image') => {
            if (publicId && !upcomingAssetPublicIds.has(publicId)) {
                await deleteS3Asset(publicId, type);
            }
        };

        if (event.thumbnail?.publicId) await safeDeleteShared(event.thumbnail.publicId, 'image');


        if (event.bottomSection?.image?.publicId) await safeDeleteShared(event.bottomSection.image.publicId, 'image');
        if (event.descriptionSection?.image?.publicId) await safeDeleteShared(event.descriptionSection.image.publicId, 'image');
        if (event.videoSection?.publicId) await safeDeleteShared(event.videoSection.publicId, 'video');

        if (event.collections) {
            for (const col of event.collections) {
                if (col.images) {
                    for (const img of col.images) {
                        if (img.publicId) await safeDeleteShared(img.publicId, 'image');
                    }
                }
                if (col.designerImage?.publicId) {
                    await safeDeleteShared(col.designerImage.publicId, 'image');
                }
            }
        }

        if (event.tickets) {
            for (const ticket of event.tickets) {
                if (ticket.image?.publicId) await safeDeleteShared(ticket.image.publicId, 'image');
            }
        }

        await Event.findByIdAndDelete(id);

        res.status(200).json({ message: "Event deleted successfully" });
    } catch (error) {
        console.error("Error deleting event:", error);
        res.status(500).json({ message: "Failed to delete event", error: error.message });
    }
};

// Get all events
export const getEvents = async (req, res) => {
    try {

        let query = {};

        // If status filter is requested
        if (req.query.status) {
            if (req.query.status === 'published') {
                // Return published events AND events with no status (backwards compatibility)
                query = {
                    $or: [
                        { status: 'published' },
                        { status: { $exists: false } },
                        { status: null }
                    ]
                };
            } else {
                query.status = req.query.status;
            }
        }

        let events = await Event.find(query).sort({ order: 1, createdAt: -1 });

        // Sort so that the latest completed event is first
        events = events.sort((a, b) => {
            const dateA = parseEventEndDate(a.date);
            const dateB = parseEventEndDate(b.date);
            const timeA = dateA ? dateA.getTime() : 0;
            const timeB = dateB ? dateB.getTime() : 0;
            return timeB - timeA;
        });

        res.status(200).json(events);
    } catch (error) {
        console.error("Error fetching events:", error);
        res.status(500).json({ message: "Failed to fetch events", error: error.message });
    }
};

// Reorder events
export const reorderEvents = async (req, res) => {
    try {
        const { orders } = req.body;

        if (!orders || !Array.isArray(orders)) {
            return res.status(400).json({ message: 'Orders array is required' });
        }

        await Promise.all(
            orders.map(({ id, order }) =>
                Event.findByIdAndUpdate(id, { order }, { new: false })
            )
        );

        const events = await Event.find().sort({ order: 1, createdAt: -1 });
        res.status(200).json(events);
    } catch (error) {
        console.error("Error reordering events:", error);
        res.status(500).json({ message: "Failed to reorder events", error: error.message });
    }
};

// Get single event by ID or slug
export const getEventById = async (req, res) => {
    try {
        const { id } = req.params;
        let event;

        // Check if id is a valid ObjectId
        if (id.match(/^[0-9a-fA-F]{24}$/)) {
            event = await Event.findById(id).populate('collections.designerId');
        }

        // If not found by ID or id is not ObjectId, try finding by slug
        if (!event) {
            event = await Event.findOne({ slug: id }).populate('collections.designerId');
        }

        let eventObj;
        if (event) {
            eventObj = event.toObject();
        } else {
            // If not found in Event, check in UpcomingEvent as fallback
            let upEvent;
            if (id.match(/^[0-9a-fA-F]{24}$/)) {
                upEvent = await UpcomingEvent.findById(id).populate('collections.designerId');
            }
            if (!upEvent) {
                upEvent = await UpcomingEvent.findOne({ slug: id }).populate('collections.designerId');
            }
            if (!upEvent) {
                return res.status(404).json({ message: "Event not found" });
            }
            const upObj = upEvent.toObject();
            eventObj = {
                ...upObj,
                date: upObj.eventDate,
                city: upObj.location || 'NEW YORK',
                eventType: 'past',
                status: 'published'
            };
        }

        // If event matches an UpcomingEvent by slug (exact or hyphen-insensitive), enrich missing/empty fields without touching database
        let matchingUp = await UpcomingEvent.findOne({ slug: eventObj.slug }).populate('collections.designerId');
        if (!matchingUp && eventObj.slug) {
            const normalizedSlug = eventObj.slug.toLowerCase().replace(/-/g, '');
            const allUpcoming = await UpcomingEvent.find({ slug: { $exists: true, $ne: '' } }).populate('collections.designerId');
            matchingUp = allUpcoming.find(u => u.slug?.toLowerCase().replace(/-/g, '') === normalizedSlug) || null;
        }
        if (matchingUp) {
            const upObj = matchingUp.toObject();
            if (!eventObj.description && upObj.description) eventObj.description = upObj.description;
            if (!eventObj.location && upObj.location) eventObj.location = upObj.location;
            if (!eventObj.eventTime && upObj.eventTime) eventObj.eventTime = upObj.eventTime;
            if (!eventObj.dressCode && upObj.dressCode) eventObj.dressCode = upObj.dressCode;
            if (!eventObj.coverImage && upObj.coverImage) eventObj.coverImage = upObj.coverImage;
            if (!eventObj.ticketBannerImage && upObj.ticketBannerImage) eventObj.ticketBannerImage = upObj.ticketBannerImage;
            if ((!eventObj.collections || eventObj.collections.length === 0) && upObj.collections && upObj.collections.length > 0) {
                eventObj.collections = upObj.collections;
            }
            if ((!eventObj.videoSection || !eventObj.videoSection.url) && upObj.videoSection && upObj.videoSection.url) {
                eventObj.videoSection = upObj.videoSection;
            }
            if ((!eventObj.partners || eventObj.partners.length === 0) && upObj.partners && upObj.partners.length > 0) {
                eventObj.partners = upObj.partners;
            }

            const descText = eventObj.description || upObj.description || upObj.descriptionSection?.text || "";
            const descImage = eventObj.coverImage || upObj.coverImage || upObj.ticketBannerImage || eventObj.thumbnail || null;
            const formatTextToHtml = (t) => {
                if (!t) return "";
                if (/<[a-z][\s\S]*>/i.test(t)) return t;
                return t.split(/\r?\n/).map(line => line.trim()).filter(Boolean).map(line => `<p class="leading-relaxed mb-4">${line}</p>`).join("");
            };

            if (!eventObj.descriptionSection || !eventObj.descriptionSection.isVisible || (!eventObj.descriptionSection.credits && !eventObj.descriptionSection.text)) {
                eventObj.descriptionSection = {
                    title: upObj.descriptionSection?.title || `About ${eventObj.eventName}`,
                    text: "",
                    credits: formatTextToHtml(descText),
                    image: descImage,
                    isVisible: Boolean(descText || descImage),
                    imageSize: "medium"
                };
            }
        }

        // Fallback Logic:
        // If collection.designerImage is missing, use collection.designerId.image
        if (eventObj.collections) {
            eventObj.collections = eventObj.collections.map(col => {
                if ((!col.designerImage || !col.designerImage.url) && col.designerId && col.designerId.image) {
                    col.designerImage = col.designerId.image;
                }

                // Also ensuring title/subtitle fallback if needed in future (optional)
                // For now, only image as requested.

                return col;
            });
        }

        res.status(200).json(eventObj);
    } catch (error) {
        console.error("Error fetching event:", error);
        res.status(500).json({ message: "Failed to fetch event", error: error.message });
    }
};
