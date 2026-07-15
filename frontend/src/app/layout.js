import "./globals.css";

export const metadata = {
  title: "ParkAllot - Smart Parking System",
  description: "Real-time 3D Parking Allotment and Gate Control Dashboard",
};

export default function RootLayout({ children }) {
  return (
    <html lang="en">
      <body>
        <div className="appContainer">
          {children}
        </div>
      </body>
    </html>
  );
}
