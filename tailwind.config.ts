import tailwindcssAnimate from "tailwindcss-animate";
import tailwindcssTypography from "@tailwindcss/typography";
import { type Config } from "tailwindcss";

export default {
  darkMode: ["class"],
  content: ["./client/index.html", "./client/src/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      screens: {
        xs: "480px",
        sm: "640px",
        md: "768px",
        lg: "1024px",
        xl: "1280px",
      },
      colors: {
        background: "hsl(var(--background))",
        foreground: "hsl(var(--foreground))",
        primary: {
          DEFAULT: "hsl(var(--primary))",
          foreground: "hsl(var(--primary-foreground))",
        },
        secondary: {
          DEFAULT: "hsl(var(--secondary))",
          foreground: "hsl(var(--secondary-foreground))",
        },
        accent: {
          DEFAULT: "hsl(var(--accent))",
          foreground: "hsl(var(--accent-foreground))",
        },
        surface: "rgba(255, 255, 255, 0.05)",
        glow: "rgba(59, 130, 246, 0.5)",
        border: "hsl(var(--border))",
        input: "hsl(var(--input))",
        ring: "hsl(var(--ring))",
        destructive: {
          DEFAULT: "hsl(var(--destructive))",
          foreground: "hsl(var(--destructive-foreground))",
        },
        muted: {
          DEFAULT: "hsl(var(--muted))",
          foreground: "hsl(var(--muted-foreground))",
        },
        // Custom palette
        cream: {
          light: "oklch(98.5% 0.004 85)",
          DEFAULT: "oklch(97% 0.006 85)",
          deep: "oklch(94% 0.01 85)",
        },
        pink: {
          soft: "oklch(92% 0.04 350)",
          accent: "oklch(70% 0.12 350)",
          deep: "oklch(55% 0.15 350)",
        },
        mint: {
          soft: "oklch(92% 0.04 180)",
          accent: "oklch(70% 0.10 180)",
          deep: "oklch(50% 0.12 180)",
        },
        gold: {
          soft: "oklch(95% 0.05 80)",
          accent: "oklch(82% 0.12 80)",
          deep: "oklch(68% 0.14 80)",
        },
        slate: {
          warm: "oklch(25% 0.01 260)",
        },
      },
      borderRadius: {
        lg: "var(--radius)",
        md: "calc(var(--radius) - 2px)",
        sm: "calc(var(--radius) - 4px)",
        xl: "1.25rem",
        "2xl": "1.75rem",
        "3xl": "2.5rem",
      },
      fontFamily: {
        display: ["Sarabun", "sans-serif"],
        body: ["Inter", "Sarabun", "sans-serif"],
      },
      keyframes: {
        "scan-line": {
          "0%": { top: "0%" },
          "100%": { top: "100%" },
        },
        "pulse-glow": {
          "0%, 100%": { opacity: "0.5", transform: "scale(1)" },
          "50%": { opacity: "1", transform: "scale(1.05)" },
        },
        ripple: {
          "0%": { transform: "scale(1)", opacity: "0.8" },
          "100%": { transform: "scale(2)", opacity: "0" },
        },
        // New refined animations
        "float-gentle": {
          "0%, 100%": { transform: "translateY(0px)" },
          "50%": { transform: "translateY(-6px)" },
        },
        "bloom-in": {
          "0%": { opacity: "0", transform: "scale(0.96)", filter: "blur(4px)" },
          "100%": { opacity: "1", transform: "scale(1)", filter: "blur(0px)" },
        },
        "slide-up-fade": {
          "0%": { opacity: "0", transform: "translateY(12px)" },
          "100%": { opacity: "1", transform: "translateY(0)" },
        },
        "card-glow": {
          "0%, 100%": { boxShadow: "0 0 0 0px oklch(70% 0.12 350 / 0)" },
          "50%": { boxShadow: "0 0 24px 4px oklch(70% 0.12 350 / 0.12)" },
        },
        "breathing-light": {
          "0%, 100%": { opacity: "0.03" },
          "50%": { opacity: "0.09" },
        },
        "pixel-pop": {
          "0%": { transform: "scale(0)", opacity: "0" },
          "70%": { transform: "scale(1.12)", opacity: "1" },
          "100%": { transform: "scale(1)", opacity: "1" },
        },
        "sign-wiggle": {
          "0%, 100%": { transform: "rotate(0deg)" },
          "25%": { transform: "rotate(-6deg)" },
          "75%": { transform: "rotate(6deg)" },
        },
        "shimmer": {
          "0%": { backgroundPosition: "200% 0" },
          "100%": { backgroundPosition: "-200% 0" },
        },
        "dot-pulse": {
          "0%, 100%": { opacity: "0.4", transform: "scale(0.8)" },
          "50%": { opacity: "1", transform: "scale(1.2)" },
        },
        "sparkle-drift": {
          "0%": { transform: "translateY(10px) translateX(0px) scale(0) rotate(0deg)", opacity: "0" },
          "30%": { opacity: "0.7" },
          "70%": { opacity: "0.5" },
          "100%": { transform: "translateY(-100px) translateX(20px) scale(1) rotate(180deg)", opacity: "0" },
        },
      },
      animation: {
        "scan-line": "scan-line 3s linear infinite",
        "pulse-glow": "pulse-glow 2s ease-in-out infinite",
        ripple: "ripple 1.5s cubic-bezier(0, 0, 0.2, 1) infinite",
        "float-gentle": "float-gentle 3.5s ease-in-out infinite",
        "bloom-in": "bloom-in 0.6s cubic-bezier(0.16, 1, 0.3, 1) both",
        "slide-up-fade": "slide-up-fade 0.5s cubic-bezier(0.16, 1, 0.3, 1) both",
        "card-glow": "card-glow 3s ease-in-out infinite",
        "breathing-light": "breathing-light 4s ease-in-out infinite",
        "pixel-pop": "pixel-pop 0.4s cubic-bezier(0.16, 1, 0.3, 1) both",
        "sign-wiggle": "sign-wiggle 2.5s ease-in-out infinite",
        "shimmer": "shimmer 3s linear infinite",
        "dot-pulse": "dot-pulse 1.5s ease-in-out infinite",
        "sparkle-drift": "sparkle-drift 4s linear infinite",
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "shimmer-gradient": "linear-gradient(110deg, transparent 30%, oklch(100% 0 0 / 0.3) 50%, transparent 70%)",
      },
      backgroundSize: {
        "shimmer": "200% 100%",
      },
      maxWidth: {
        "prose": "72ch",
        "card": "420px",
      },
      spacing: {
        "18": "4.5rem",
        "22": "5.5rem",
        "30": "7.5rem",
      },
    },
  },
  plugins: [tailwindcssAnimate, tailwindcssTypography],
} satisfies Config;