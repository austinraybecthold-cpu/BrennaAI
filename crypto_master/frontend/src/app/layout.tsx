import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {title:"BrennaAI | Intelligence Desk",description:"Crypto market research, evidence and paper simulation."};
export default function Layout({children}:{children:React.ReactNode}) {
 return <html lang="en"><body>{children}</body></html>;
}
