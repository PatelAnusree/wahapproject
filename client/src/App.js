import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";

import Home from "./pages/Home";
import EventList from "./pages/EventList";
import EventDetails from "./pages/Eventdetails";
import EventMap from "./pages/EventMap";
import AdminDashboard from "./pages/AdminDashboard";
import AdminCreateEvent from "./pages/Admincreateevent";
import AdminEditEvent from "./pages/AdminEditEvent";
import AdminMapEditor from "./pages/AdminMapeditor";
import QrScanner from "./pages/QrScanner";
import ManagerBanners from "./pages/ManagerBanners";
import SignIn from "./pages/SignIn";
import SignUp from "./pages/SignUp";
import Profile from "./pages/Profile";
import BecomeOrganizer from "./pages/BecomeOrganizer";
import OrganizerDashboard from "./pages/OrganizerDashboard";
import OrganizerCreateEvent from "./pages/OrganizerCreateEvent";
import OrganizerEditEvent from "./pages/OrganizerEditEvent";

import Navbar from "./components/Navbar";
import Footer from "./components/Footer";
import RequireEventManager from "./components/RequireEventManager";
import { useAuth } from "./context/AuthContext";

// ─── Route Guards ────────────────────────────────────────────────────────────

/**
 * Requires the user to be logged in.
 */
const RequireAuth = ({ children }) => {
  const { isLoggedIn, loading } = useAuth();
  if (loading) return null;
  if (!isLoggedIn) return <Navigate to="/signin" replace />;
  return children;
};

/**
 * Requires a specific role. Falls back to /signin if not authenticated,
 * or "/" if authenticated but wrong role.
 */
const RequireRole = ({ role: requiredRole, children }) => {
  const { isLoggedIn, role, loading } = useAuth();
  if (loading) return null;
  if (!isLoggedIn) return <Navigate to="/signin" replace />;
  if (role !== requiredRole) return <Navigate to="/" replace />;
  return children;
};

/**
 * Allows admin OR organizer.
 */
const RequireOrganizerOrAdmin = ({ children }) => {
  const { isLoggedIn, role, loading } = useAuth();
  if (loading) return null;
  if (!isLoggedIn) return <Navigate to="/signin" replace />;
  if (role !== "organizer" && role !== "admin") return <Navigate to="/" replace />;
  return children;
};

// ─── App layout ──────────────────────────────────────────────────────────────

function AppContent() {
  const location = useLocation();
  // The map pages use the whole screen and have their own way back.
  const hideNavbarFooter = /^\/(event\/[^/]+\/map|(admin|organizer)\/map\/)/.test(location.pathname);

  return (
    <>
      {!hideNavbarFooter && <Navbar />}
      <Routes>
        {/* Public */}
        <Route path="/" element={<Home />} />
        <Route path="/events" element={<EventList />} />
        <Route path="/event/:id" element={<EventDetails />} />
        <Route path="/event/:id/map" element={<EventMap />} />
        <Route path="/signin" element={<SignIn />} />
        <Route path="/signup" element={<SignUp />} />

        {/* Any logged-in user */}
        <Route path="/scan-qr" element={<RequireAuth><QrScanner /></RequireAuth>} />
        <Route path="/profile" element={<RequireAuth><Profile /></RequireAuth>} />
        <Route path="/become-organizer" element={<RequireAuth><BecomeOrganizer /></RequireAuth>} />

        {/* Organizer dashboard */}
        <Route path="/organizer" element={<RequireOrganizerOrAdmin><OrganizerDashboard /></RequireOrganizerOrAdmin>} />
        <Route path="/organizer/create" element={<RequireOrganizerOrAdmin><OrganizerCreateEvent /></RequireOrganizerOrAdmin>} />
        <Route path="/organizer/edit/:id" element={<RequireOrganizerOrAdmin><RequireEventManager><OrganizerEditEvent /></RequireEventManager></RequireOrganizerOrAdmin>} />
        <Route path="/organizer/map/:eventId" element={<RequireOrganizerOrAdmin><RequireEventManager><AdminMapEditor /></RequireEventManager></RequireOrganizerOrAdmin>} />

        {/* Admin only */}
        <Route path="/admin" element={<RequireRole role="admin"><AdminDashboard /></RequireRole>} />
        <Route path="/admin/create" element={<RequireRole role="admin"><AdminCreateEvent /></RequireRole>} />
        <Route path="/admin/edit/:id" element={<RequireRole role="admin"><AdminEditEvent /></RequireRole>} />
        <Route path="/admin/map/:eventId" element={<RequireRole role="admin"><AdminMapEditor /></RequireRole>} />
        <Route path="/admin/banners" element={<RequireRole role="admin"><ManagerBanners /></RequireRole>} />

        {/* Fallback */}
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      {!hideNavbarFooter && <Footer />}
    </>
  );
}

function App() {
  return (
    <BrowserRouter>
      <AppContent />
    </BrowserRouter>
  );
}

export default App;
