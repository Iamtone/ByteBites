import type {Metadata} from 'next';
import './globals.css';
export const metadata:Metadata={title:'ByteBites — Your studio, your story',description:'ByteBites customer and employee portal. Prepare paperwork, request appointments, and plan your next piece.'};
export default function RootLayout({children}:{children:React.ReactNode}){return <html lang="en"><body>{children}</body></html>}
