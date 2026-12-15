import React, { useEffect, useState } from "react";
import axios from "axios";
import { toast, Toaster } from "react-hot-toast";
import { baseURL } from "../config/api";
import BusinessOpportunitiesManager from "../components/BusinessOpportunitiesManager";
import LandingContentSectionsManager from "../components/LandingContentSectionsManager";
import CharityLogosManager from "../components/CharityLogosManager";

const LandingPageManager = () => {
    const [landingData, setLandingData] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        const fetchLandingPage = async () => {
            try {
                const response = await axios.get(`${baseURL}/api/landing-page`);
                setLandingData(response.data);
            } catch (error) {
                console.error("Error fetching landing page content:", error);
                toast.error("Failed to load landing page content");
            } finally {
                setLoading(false);
            }
        };

        fetchLandingPage();
    }, []);

    return (
        <div className="min-h-screen bg-[#111] p-8 pb-32 text-white">
            <Toaster position="top-right" />

            <div className="mb-2">
                <h1 className="bg-gradient-to-r from-[#C7913E] to-[#E9B161] bg-clip-text text-3xl font-bold text-transparent">
                    Landing Page Manager
                </h1>
                <p className="mt-2 text-gray-400">
                    Manage the content, business opportunity cards, and charity logos of the user landing page.
                </p>
            </div>

            <BusinessOpportunitiesManager
                landingData={landingData}
                loading={loading}
                onPageUpdated={setLandingData}
            />

            <LandingContentSectionsManager
                landingData={landingData}
                loading={loading}
                onPageUpdated={setLandingData}
            />

            <CharityLogosManager />
        </div>
    );
};

export default LandingPageManager;
