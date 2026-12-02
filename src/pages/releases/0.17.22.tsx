import { ReleaseNotes } from "../../components/ReleaseNotes"

export const metadata = {
  title: "Kudzu 0.17.22 - Live reload for mixed-case HTML files",
  description: "Public HTML files with uppercase or mixed-case extensions now receive the development live reload client.",
  url: "https://kudzujs.cloud/releases/0.17.22"
}

export default function ReleasePage() {
  return <ReleaseNotes version="0.17.22" title="Live reload for mixed-case HTML files">
    <h2>Reload public HTML after edits</h2>
    <p>A public page named help.HTML now receives the same live reload script as help.html. The dev server adds the script to the HTTP response without modifying the file on disk.</p>
  </ReleaseNotes>
}
