// import SidebarEmployee from "./SidebarEmployee";
// import NavbarEmployee from "./NavbarEmployee";
// import { Outlet } from "react-router-dom";

// const LayoutEmployee = () => {
//   return (
//     <div className="flex h-screen bg-gradient-to-br from-blue-100 via-white to-blue-300">
//       <SidebarEmployee />
//       <div className="flex flex-col flex-1 shadow-2xl rounded-l-3xl overflow-hidden">
//         <NavbarEmployee />
//         <main className="p-6 md:p-8 overflow-y-auto bg-white rounded-tl-3xl min-h-0 flex-1">
//           <Outlet />
//         </main>
//       </div>
//     </div>
//   );
// };

// export default LayoutEmployee;




import React, { useState, useEffect, useContext } from "react";
import SidebarEmployee from "./SidebarEmployee";
import NavbarEmployee from "./NavbarEmployee";
import { Outlet } from "react-router-dom";
import { AuthContext } from "../../context/AuthContext";
import { getNotices } from "../../api";
import Swal from "sweetalert2";
import EmployeeAICopilot from "./EmployeeAICopilot";

const LayoutEmployee = () => {
  const { user } = useContext(AuthContext);
  const [theme, setTheme] = useState(sessionStorage.getItem("employeeTheme") || "bubbles");
  const [bubbles, setBubbles] = useState([]);
  const [isMobile, setIsMobile] = useState(window.innerWidth < 768);

  const themeBgImage = "https://image2url.com/r2/default/images/1772457362735-3b1e508e-e9da-4614-8ffd-86efe3e119ba.png";

  const toggleTheme = (selectedTheme) => {
    setTheme(selectedTheme);
    sessionStorage.setItem("employeeTheme", selectedTheme);
    if (selectedTheme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }
  };

  useEffect(() => {
    const handleResize = () => {
      setIsMobile(window.innerWidth < 768);
    };
    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, []);

  useEffect(() => {
    if (theme === "dark") {
      document.documentElement.classList.add("dark");
    } else {
      document.documentElement.classList.remove("dark");
    }

    if (theme === "bubbles") {
      const newBubbles = Array.from({ length: 8 }).map((_, i) => ({
        id: i,
        size: Math.random() * 180 + 60,
        left: Math.random() * 100,
        top: Math.random() * 100,
        color: Math.random() > 0.6 ? '#93C5FD' : '#E0F2FE', // Soft blue shades
        opacity: Math.random() > 0.6 ? 0.6 : 0.8,
        duration: Math.random() * 20 + 10,
        delay: Math.random() * 10,
      }));
      setBubbles(newBubbles);
    } else {
      setBubbles([]);
    }
  }, [theme]);

  // Meeting Reminder Logic
  useEffect(() => {
    let popupShownFor = JSON.parse(sessionStorage.getItem("meetingPopupsShown") || "[]");

    const checkMeetings = async () => {
      try {
        const notices = await getNotices();
        if (!Array.isArray(notices)) return;

        const now = new Date();
        let showedPopup = false;

        notices.forEach(notice => {
          if (notice.meetingDate && notice.meetingTime) {
            const [year, month, day] = notice.meetingDate.split("-");
            const [hours, minutes] = notice.meetingTime.split(":");
            const meetingTime = new Date(year, month - 1, day, hours, minutes);

            const diffMs = meetingTime - now;
            const diffMinutes = diffMs / 60000;

            console.log(`[Meeting Reminder] Checking meeting "${notice.title}" at ${meetingTime}. Diff: ${diffMinutes.toFixed(2)} mins`);

            // If meeting is within next 30 mins or started within the last 15 mins
            if (diffMinutes >= -15 && diffMinutes <= 30) {
              if (!popupShownFor.includes(notice._id)) {
                console.log(`[Meeting Reminder] Triggering popup for "${notice.title}"`);
                Swal.fire({
                  title: "Upcoming Meeting Reminder!",
                  html: `You have a meeting scheduled at <b>${notice.meetingTime}</b>.<br/>Please be ready.`,
                  icon: "info",
                  confirmButtonText: "Okay",
                  confirmButtonColor: "#4F46E5",
                });
                popupShownFor.push(notice._id);
                showedPopup = true;
              } else {
                console.log(`[Meeting Reminder] Popup already shown in this session for "${notice.title}"`);
              }
            }
          }
        });

        if (showedPopup) {
          sessionStorage.setItem("meetingPopupsShown", JSON.stringify(popupShownFor));
        }

      } catch (error) {
        console.error("Error fetching notices for meeting check:", error);
      }
    };

    checkMeetings();
    const interval = setInterval(checkMeetings, 60000); // Check every minute
    return () => clearInterval(interval);
  }, []);

  // Define background classes based on theme
  const getMainClassNames = () => {
    if (theme === 'dark') return 'bg-gray-900 text-gray-100';
    if (theme === 'white') return 'bg-white text-gray-800';
    return 'bg-[#F8FAFF] text-gray-800';
  };

  // Define wrapper styles (Sidebar/Navbar container) based on theme
  const getWrapperStyles = () => {
    if (theme === 'dark') return 'bg-gray-900/80 backdrop-blur-sm shadow-[4px_0_24px_rgba(0,0,0,0.5)] border-r border-gray-700';
    return 'bg-white/70 backdrop-blur-sm shadow-[4px_0_24px_rgba(0,0,0,0.02)]';
  };

  const getNavWrapperStyles = () => {
    if (theme === 'dark') return 'bg-gray-900/80 backdrop-blur-sm shadow-[0_4px_24px_rgba(0,0,0,0.5)] border-b border-gray-700';
    return 'bg-white/70 backdrop-blur-sm shadow-[0_4px_24px_rgba(0,0,0,0.02)]';
  };

  const [mobileOpen, setMobileOpen] = useState(false);
  const navTemplate = user?.navTemplate || "sidebar";

  return (
    <div className={`flex h-screen w-full overflow-hidden transition-colors duration-500 ${getMainClassNames()}`}>

      {/* SIDEBAR */}
      {(navTemplate === "sidebar" || isMobile) && (
        <SidebarEmployee mobileOpen={mobileOpen} setMobileOpen={setMobileOpen} />
      )}

      <div className="flex flex-col flex-1 min-w-0">

        {/* NAVBAR */}
        <div className={`relative z-30 flex-shrink-0 transition-colors duration-500`}>
          <NavbarEmployee
            currentTheme={theme}
            onThemeChange={toggleTheme}
            mobileOpen={mobileOpen}
            setMobileOpen={setMobileOpen}
          />
        </div>

        <main className="relative flex-1 overflow-hidden bg-transparent">
          <style>{`
            @keyframes blob-bounce {
              0% { transform: translate(0, 0) scale(1); }
              33% { transform: translate(30px, -50px) scale(1.1); }
              66% { transform: translate(-20px, 20px) scale(0.9); }
              100% { transform: translate(0, 0) scale(1); }
            }
          `}</style>

          {/* BACKGROUND LAYERS */}
          <div className="absolute inset-0 pointer-events-none z-0 overflow-hidden">
            {theme === "bubbles" && bubbles.map((bubble) => (
              <div key={bubble.id} className="absolute rounded-full"
                style={{
                  width: `${bubble.size}px`, height: `${bubble.size}px`,
                  left: `${bubble.left}%`, top: `${bubble.top}%`,
                  backgroundColor: bubble.color, opacity: bubble.opacity,
                  filter: "blur(2px)", animation: `blob-bounce ${bubble.duration}s infinite ease-in-out alternate`,
                  animationDelay: `${bubble.delay}s`,
                }}
              />
            ))}

            {theme === "image" && (
              <div className="absolute inset-0 opacity-1000 transition-opacity duration-700"
                style={{ backgroundImage: `url(${themeBgImage})`, backgroundSize: 'cover', backgroundPosition: 'center', backgroundRepeat: 'no-repeat' }}
              />
            )}
          </div>

          {/* CONTENT AREA */}
          <div className="relative h-full w-full overflow-y-auto p-3 md:p-6 lg:p-8 custom-scrollbar">
            <Outlet />
          </div>
        </main>
      </div>

      {/* 🤖 Floating AI Copilot — visible on all Employee pages */}
      <EmployeeAICopilot employee={user} />
    </div>
  );
};

export default LayoutEmployee;