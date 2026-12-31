// The link preview uses only the name already in the address: no listens or covers,
// so a private profile reveals nothing by being shared.
export async function generateMetadata({ params }) {
  const { username } = await params;
  const title = `@${String(username).slice(0, 30)}’s year in records`;
  const description = "Top records, top artists and the story of the year on Tornamesa.";
  return {
    title,
    description,
    openGraph: { title, description, type: "website" },
    twitter: { card: "summary_large_image", title, description },
  };
}

export default function YearlyTopLayout({ children }) {
  return children;
}
