import { ReleaseNotes } from "../../components/ReleaseNotes"

export const metadata = {
  title: "Kudzu 0.17.23 - Focus percent-sign fragments after navigation",
  description: "Enhanced navigation handles a literal percent sign in a destination fragment without losing layout state.",
  url: "https://kudzujs.cloud/releases/0.17.23"
}

export default function ReleasePage() {
  return <ReleaseNotes version="0.17.23" title="Focus percent-sign fragments after navigation">
    <h2>Follow links to IDs containing a percent sign</h2>
    <p>Both #100% and #100%25 can focus an element whose ID is 100%. If no element matches, the usual route heading or main element receives focus and the page scrolls to the top.</p>
  </ReleaseNotes>
}
