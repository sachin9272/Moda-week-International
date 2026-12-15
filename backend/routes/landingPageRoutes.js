import express from "express";
import {
    getLandingPage,
    updateLandingPage,
    addCharityLogos,
    deleteCharityLogo,
    updateCharityLogoLink,
    updateBusinessOpportunitiesMeta,
    addBusinessOpportunityItem,
    updateBusinessOpportunityItem,
    deleteBusinessOpportunityImage,
    deleteBusinessOpportunityItem,
    reorderBusinessOpportunityItems,
    updateLandingSections,
} from "../controllers/landingPageController.js";
import { setFolder, uploadS3 } from "../config/s3Config.js";
import { protect, authorizePermission, optionalProtectAndAuthorize } from '../middlewares/authMiddleware.js';

const router = express.Router();

router.get("/", optionalProtectAndAuthorize('landing_page', 'view'), getLandingPage);
router.put(
    "/",
    protect,
    authorizePermission('landing_page', 'edit'),
    setFolder("landing-page"),
    uploadS3.fields([{ name: "modaIntroImage", maxCount: 1 }]),
    updateLandingPage
);

// Landing page content sections (Calling Banner, What's Happening, Differentiators, Featured Productions, Charities text, Final CTA)
router.put(
    "/sections",
    protect,
    authorizePermission('landing_page', 'edit'),
    setFolder("landing-page"),
    uploadS3.fields([{ name: "finalCtaImage", maxCount: 1 }]),
    updateLandingSections
);

// Business Opportunities ("EXPLORE BUSINESS OPPORTUNITIES" section)
router.patch(
    "/business-opportunities",
    protect,
    authorizePermission('landing_page', 'edit'),
    updateBusinessOpportunitiesMeta
);
router.put(
    "/business-opportunities/reorder",
    protect,
    authorizePermission('landing_page', 'edit'),
    reorderBusinessOpportunityItems
);
router.post(
    "/business-opportunities/items",
    protect,
    authorizePermission('landing_page', 'edit'),
    setFolder("landing-page/business-opportunities"),
    uploadS3.single("image"),
    addBusinessOpportunityItem
);
router.put(
    "/business-opportunities/items/:itemId",
    protect,
    authorizePermission('landing_page', 'edit'),
    setFolder("landing-page/business-opportunities"),
    uploadS3.single("image"),
    updateBusinessOpportunityItem
);
router.delete(
    "/business-opportunities/items/:itemId/image",
    protect,
    authorizePermission('landing_page', 'edit'),
    deleteBusinessOpportunityImage
);
router.delete(
    "/business-opportunities/items/:itemId",
    protect,
    authorizePermission('landing_page', 'edit'),
    deleteBusinessOpportunityItem
);

// Charity logos ("CHARITIES WE SUPPORT" section) - multiple images per upload
router.post(
    "/charity-logos",
    protect,
    authorizePermission('landing_page', 'edit'),
    setFolder("landing-page/charity-logos"),
    uploadS3.array("charityLogos", 20),
    addCharityLogos
);
router.patch(
    "/charity-logos/:logoId",
    protect,
    authorizePermission('landing_page', 'edit'),
    updateCharityLogoLink
);
router.delete(
    "/charity-logos/:logoId",
    protect,
    authorizePermission('landing_page', 'edit'),
    deleteCharityLogo
);

export default router;
