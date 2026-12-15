import mongoose from "mongoose";

export const DEFAULT_BUSINESS_OPPORTUNITIES = [
    {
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

const businessOpportunityItemSchema = new mongoose.Schema(
    {
        key: { type: String, default: "" },
        title: { type: String, required: true, trim: true },
        description: { type: String, default: "" },
        badge: { type: String, default: "" },
        link: { type: String, default: "" },
        defaultImageKey: { type: String, default: "" },
        useDefaultImage: { type: Boolean, default: true },
        image: {
            url: { type: String, default: "" },
            publicId: { type: String, default: "" },
        },
    },
    { _id: true }
);

const differentiatorItemSchema = new mongoose.Schema(
    {
        icon: { type: String, default: "Globe" },
        title: { type: String, required: true, trim: true },
        description: { type: String, default: "" },
    },
    { _id: true }
);

const landingPageSchema = new mongoose.Schema(
    {
        modaIntroSection: {
            title: { type: String, default: "MODA WEEK INTERNATIONAL" },
            content: {
                type: String,
                default:
                    "We offer a international exposure business platform that showcases established, emerging fashion designers and business acumen . Our mission is to celebrate diversity, sustainability, and foster innovation. Through our comprehensive services, including fashion expos, international fashion events, and impactful marketing and promotion strategies, we aim to elevate the visibility and success of all our clientele participants and companies partnership.",
            },
            useDefaultImage: { type: Boolean, default: true },
            image: {
                url: { type: String, default: "" },
                publicId: { type: String, default: "" },
            },
        },
        callingBanner: {
            title: { type: String, default: "Calling All Designers" },
            subtitle: { type: String, default: "Showcase your collections on a global stage." },
            ctaText: { type: String, default: "Apply to Showcase Today" },
            ctaLink: { type: String, default: "/service?tab=designer" },
        },
        whatsHappeningSection: {
            heading: { type: String, default: "WHAT'S HAPPENING" },
            eyebrow: { type: String, default: "UPCOMING EVENT" },
            ctaText: { type: String, default: "VIEW EVENT DETAILS" },
        },
        businessOpportunitiesSection: {
            initialized: { type: Boolean, default: false },
            heading: { type: String, default: "EXPLORE BUSINESS OPPORTUNITIES" },
            subheading: {
                type: String,
                default: "Clear pathways for each audience to collaborate, grow, and lead",
            },
            items: {
                type: [businessOpportunityItemSchema],
                default: [],
            },
        },
        differentiatorsSection: {
            initialized: { type: Boolean, default: false },
            items: {
                type: [differentiatorItemSchema],
                default: [],
            },
        },
        featuredProductionsSection: {
            eyebrow: { type: String, default: "GLOBAL RUNWAYS" },
            heading: { type: String, default: "FEATURED PRODUCTIONS" },
            ctaText: { type: String, default: "VIEW GALLERY" },
        },
        // Logos shown in the "CHARITIES WE SUPPORT" section of the landing page
        charitiesSection: {
            heading: { type: String, default: "CHARITIES WE SUPPORT" },
            description: {
                type: String,
                default:
                    "Through our productions and partnerships, MWINTL supports charitable initiatives that advance education, community empowerment, and cultural preservation.",
            },
            logos: {
                type: [
                    {
                        url: { type: String, required: true },
                        publicId: { type: String, default: "" },
                        name: { type: String, default: "" },
                        link: { type: String, default: "" },
                    },
                ],
                default: [],
            },
        },
        finalCtaSection: {
            eyebrow: { type: String, default: "ELEVATE YOUR FASHION PRESENCE" },
            title: { type: String, default: "BUILD YOUR BUSINESS\nWITH MWINTL" },
            description: {
                type: String,
                default:
                    "Join an international fashion platform creating opportunities, strategic connections, and global impact across premier commercial and cultural markets.",
            },
            primaryCtaText: { type: String, default: "APPLY NOW" },
            primaryCtaLink: { type: String, default: "/registration" },
            secondaryCtaText: { type: String, default: "INQUIRE ABOUT PARTNERSHIPS" },
            secondaryCtaLink: { type: String, default: "/contact" },
            useDefaultImage: { type: Boolean, default: true },
            image: {
                url: { type: String, default: "" },
                publicId: { type: String, default: "" },
            },
        },
    },
    { timestamps: true }
);

export default mongoose.model("LandingPage", landingPageSchema);
