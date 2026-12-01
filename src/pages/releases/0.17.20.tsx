import { ReleaseNotes } from "../../components/ReleaseNotes"

export const metadata = {
  title: "Kudzu 0.17.20 - WebAssembly assets and IPv6 dev URLs",
  description: "Stream WebAssembly modules from the development server and open its printed IPv6 URL.",
  url: "https://kudzujs.cloud/releases/0.17.20"
}

export default function ReleasePage() {
  return <ReleaseNotes version="0.17.20" title="WebAssembly assets and IPv6 dev URLs">
    <h2>Stream public WebAssembly modules</h2>
    <p>The dev server serves WebAssembly with the MIME type required by WebAssembly.compileStreaming(). Asset extensions are matched without case sensitivity.</p>
    <h2>Open the printed IPv6 URL</h2>
    <p>When HOST is an IPv6 address such as ::1, the terminal now prints the address in brackets so you can open the URL directly.</p>
  </ReleaseNotes>
}
