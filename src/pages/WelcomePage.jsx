import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { HOME_RECORD_PATH } from "../utils/homeRecordEntry";
import Footer from "../components/Footer";

export default function WelcomePage() {
  const navigate = useNavigate();
  const { state } = useLocation();
  const finish = () => state?.startHomeRecord
    ? navigate(HOME_RECORD_PATH, { replace: true, state: { claimHomepageAnswer: true } })
    : navigate("/dashboard");
  const [userName, setUserName] = useState("");

  useEffect(() => {
    // Get user name from localStorage
    const name = localStorage.getItem("user_name");
    if (name) {
      setUserName(name);
    }
    
    // Mark that user has been to welcome page
    localStorage.setItem("has_been_to_welcome", "true");
  }, []);

  return (
    <div className="min-h-screen bg-white flex flex-col font-brand">
      {/* Header with Logo */}
      <div className="flex items-center p-12">
        <div className="flex items-center space-x-3">
          <img 
            src="/assets/logo.png" 
            alt="Home Truth Logo" 
            className="w-80 h-20"
          />
        </div>
      </div>

      {/* Main Content */}
      <div className="flex-1 flex items-center justify-center px-4 sm:px-8 md:px-16 lg:px-32 xl:px-96">
        <div className="w-full max-w-4xl text-center">
          {/* Welcome Message */}
          <div className="mb-12">
            <h1 className="text-3xl sm:text-4xl md:text-5xl text-gray-800 mb-4">
              Welcome, {userName || "User"}!
            </h1>
            <p className="text-lg sm:text-xl text-gray-600 mb-8">
              Ask a question, keep your home’s records, or pick up a task.
            </p>
          </div>

          {/* Action Buttons */}
          <div className="flex flex-col sm:flex-row gap-4 sm:gap-6 justify-center items-center mb-8">
            <button
              onClick={() => navigate("/ask-ai")}
              className="bg-ht-cyan hover:bg-ht-cyan-light text-white px-12 py-4 rounded-lg text-lg font-medium transition-colors w-full sm:w-96"
            >
              Ask HomeTruth
            </button>
            <button
              onClick={finish}
              className="bg-white hover:bg-gray-50 text-gray-800 border-2 border-gray-300 px-12 py-4 rounded-lg text-lg font-medium transition-colors w-full sm:w-96"
            >
              Open my workspace
            </button>
          </div>

          {/* Info Text */}
          <p className="text-sm text-gray-500">
            You can update your profile from your account whenever you choose.
          </p>
        </div>
      </div>
      
      {/* Footer */}
      <Footer />
    </div>
  );
}
