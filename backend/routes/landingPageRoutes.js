import express from "express";
import {
    getLandingPage,
    updateLandingPage,
    addCharityLogos,
    deleteCharityLogo,
    updateCharityLogoLink,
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
