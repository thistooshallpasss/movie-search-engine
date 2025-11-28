// frontend/src/hooks/useTheme.ts
import { useEffect, useState } from "react";

type Theme = "light" | "dark";

export const useTheme = () => {
    const [theme, setTheme] = useState<Theme>(() => {
        if (typeof window === "undefined") return "dark";

        const stored = window.localStorage.getItem("theme") as Theme | null;
        if (stored === "light" || stored === "dark") return stored;

        // default (tumhandle dark rakho)
        return "dark";
    });

    useEffect(() => {
        if (typeof window === "undefined") return;

        const root = document.documentElement; // <html>

        // pehle dono hatao
        root.classList.remove("light", "dark");
        // phir current theme lagao
        root.classList.add(theme);

        window.localStorage.setItem("theme", theme);
    }, [theme]);

    const toggleTheme = () => {
        setTheme((prev) => (prev === "dark" ? "light" : "dark"));
    };

    return { theme, toggleTheme };
};
