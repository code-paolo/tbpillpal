import {
  createContext,
  useContext,
  useState,
  useEffect,
  ReactNode,
} from "react";
import { useLocation } from "react-router-dom";

interface MenuContextType {
  isExpanded: boolean;
  activeItem: string | null;
  toggleMenu: () => void;
  setActiveItem: (item: string) => void;
  closeMenu: () => void;
}

const MenuContext = createContext<MenuContextType>({
  isExpanded: false,
  activeItem: null,
  toggleMenu: () => {},
  setActiveItem: () => {},
  closeMenu: () => {},
});

export function MenuProvider({ children }: { children: ReactNode }) {
  const [isExpanded, setIsExpanded] = useState(
    localStorage.getItem("menuExpanded") === "true"
  );
  const [activeItem, setActiveItem] = useState<string | null>(null);
  const location = useLocation();

  // Update active menu item based on route
  useEffect(() => {
    const path = location.pathname;
    if (path.includes("/dashboard")) {
      if (path === "/dashboard") {
        setActiveItem("dashboard");
      } else if (path.includes("/patients")) {
        setActiveItem("patients");
      } else if (path.includes("/screening")) {
        setActiveItem("screening");
      } else if (path.includes("/lab-results")) {
        setActiveItem("lab-results");
      } else if (path.includes("/monthly-checkups")) {
        setActiveItem("monthly-checkups");
      } else if (path.includes("/medication-intake")) {
        setActiveItem("medication-intake");
      } else if (path.includes("/adverse-reactions")) {
        setActiveItem("adverse-reactions");
      } else if (path.includes("/notifications")) {
        setActiveItem("notifications");
      } else if (path.includes("/admin")) {
        setActiveItem("admin");
      }
    }
  }, [location]);

  // Save menu state to localStorage
  useEffect(() => {
    localStorage.setItem("menuExpanded", isExpanded.toString());
  }, [isExpanded]);

  const toggleMenu = () => setIsExpanded((prev) => !prev);
  const closeMenu = () => setIsExpanded(false);

  return (
    <MenuContext.Provider
      value={{
        isExpanded,
        activeItem,
        toggleMenu,
        setActiveItem,
        closeMenu,
      }}
    >
      {children}
    </MenuContext.Provider>
  );
}

export const useMenu = () => useContext(MenuContext);
