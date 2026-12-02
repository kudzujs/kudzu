import { ReleaseNotes } from "../../components/ReleaseNotes"

export const metadata = {
  title: "Kudzu 0.17.21 - Web app manifests in development",
  description: "Preview web app manifests with the standard media type in the Kudzu development server.",
  url: "https://kudzujs.cloud/releases/0.17.21"
}

export default function ReleasePage() {
  return <ReleaseNotes version="0.17.21" title="Web app manifests in development">
    <h2>Serve manifest files with their standard media type</h2>
    <p>Public .webmanifest files now use application/manifest+json in development, including when served under a configured base path.</p>
    <h2>Run dev server tests in isolation</h2>
    <p>The port, reload, and runtime route tests now use temporary projects so parallel runs do not share source edits, build locks, or output files.</p>
  </ReleaseNotes>
}
