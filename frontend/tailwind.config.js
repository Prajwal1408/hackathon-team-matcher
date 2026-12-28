/** @type {import('tailwindcss').Config} */
export default {
  content: ["./index.html", "./src/**/*.{js,jsx}"],
  theme: {
    extend: {
      colors: {
        ink: "#172033",
        muted: "#707b91",
        brand: "#5b5ce2",
        canvas: "#f6f7fb",
      },
      boxShadow: {
        card: "0 12px 40px rgba(27, 38, 74, 0.06)",
      },
    },
  },
  plugins: [],
};
