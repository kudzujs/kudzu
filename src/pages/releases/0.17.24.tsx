import { ReleaseNotes } from "../../components/ReleaseNotes"

export const metadata = {
  title: "Kudzu 0.17.24 - Preserve array state correctly during live reload",
  description: "Live reload skips arrays that would lose data in a JSON snapshot.",
  url: "https://kudzujs.cloud/releases/0.17.24"
}

export default function ReleasePage() {
  return <ReleaseNotes version="0.17.24" title="Preserve array state correctly during live reload">
    <h2>Skip arrays that change during serialization</h2>
    <p>During development, live reload restores ordinary dense arrays of JSON-safe values. Arrays with custom prototypes or missing slots are left at their fresh build values rather than restored with different contents.</p>
  </ReleaseNotes>
}
