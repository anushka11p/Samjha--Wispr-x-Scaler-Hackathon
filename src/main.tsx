import { StrictMode, Suspense, lazy } from "react"
import { createRoot } from "react-dom/client"
import { HashRouter, Route, Routes } from "react-router-dom"
import "./index.css"

const Landing = lazy(() => import("./pages/Landing"))
const AppPage = lazy(() => import("./pages/AppPage"))
const CopyPage = lazy(() => import("./pages/CopyPage"))
const LenderPage = lazy(() => import("./pages/LenderPage"))
const OfficerPage = lazy(() => import("./pages/OfficerPage"))
const KioskPage = lazy(() => import("./pages/KioskPage"))
const CallPage = lazy(() => import("./pages/CallPage"))
const CallbackPage = lazy(() => import("./pages/CallbackPage"))
const MinePage = lazy(() => import("./pages/MinePage"))
const DemoPage = lazy(() => import("./pages/DemoPage"))

function Loading() {
  return (
    <div className="grid min-h-svh place-items-center bg-ink">
      <div className="size-10 animate-pulse rounded-full bg-[radial-gradient(circle_at_35%_30%,#ffe2a6,#f0961a_60%,#a85a00)]" />
    </div>
  )
}

// The Android app opens straight on the app itself, not the website's front page.
const native = !!(window as unknown as { Capacitor?: { isNativePlatform?: () => boolean } }).Capacitor?.isNativePlatform?.()
if (native && (location.hash === "" || location.hash === "#/")) location.hash = "#/app"

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <HashRouter>
      <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<Landing />} />
          <Route path="/app" element={<AppPage />} />
          <Route path="/copy" element={<CopyPage />} />
          <Route path="/lender" element={<LenderPage />} />
          <Route path="/officer" element={<OfficerPage />} />
          <Route path="/b/:code" element={<KioskPage />} />
          <Route path="/call" element={<CallPage />} />
          <Route path="/callback" element={<CallbackPage />} />
          <Route path="/demo" element={<DemoPage />} />
          <Route path="/mine" element={<MinePage />} />
          <Route path="/mine/:token" element={<MinePage />} />
          <Route path="*" element={<Landing />} />
        </Routes>
      </Suspense>
    </HashRouter>
  </StrictMode>,
)

// Installable, and still usable offline once loaded: the phone's voice takes over and sessions wait in an outbox.
if (import.meta.env.PROD && !native && "serviceWorker" in navigator) {
  window.addEventListener("load", () => void navigator.serviceWorker.register("./sw.js"))
}
