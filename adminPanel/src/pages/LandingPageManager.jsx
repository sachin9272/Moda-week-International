import React from "react";
import { Toaster } from "react-hot-toast";
import CharityLogosManager from "../components/CharityLogosManager";

const LandingPageManager = () => {
    return (
        <div className="min-h-screen bg-[#111] p-8 pb-32 text-white">
            <Toaster position="top-right" />

            <div className="mb-2">
                <h1 className="bg-gradient-to-r from-[#C7913E] to-[#E9B161] bg-clip-text text-3xl font-bold text-transparent">
                    Landing Page Manager
                </h1>
                <p className="mt-2 text-gray-400">
                    Manage the content of the user landing page.
                </p>
            </div>

            <CharityLogosManager />
        </div>
    );
};

export default LandingPageManager;
