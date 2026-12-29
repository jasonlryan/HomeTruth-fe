import SourceReview from "../components/SourceReview";
// src/pages/MyBookmarks.jsx

import { useEffect, useState } from "react";
import api, { getBookmarkedProperties } from "../api/api";

const MyBookmarks = () => {
  const [failure,setFailure]=useState("");
  async function change(bookmark,decision,amount){
    setFailure("");
    try{
      await api.post("/api/action-review",{area:"shortlist",bookmark,decision,amount});
      setBookmarks((await getBookmarkedProperties()).filter(x=>!x.property_details?.removedFromShortlist));
    }catch{setFailure("Could not update this listing. Please try again.")}
  }
  const [bookmarks, setBookmarks] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    getBookmarkedProperties()
      .then((data) => {
        setBookmarks(data.filter(x=>!x.property_details?.removedFromShortlist)); // this must be the array
      })
      .catch((err) => {
        console.error("❌ Error fetching bookmarks", err);
      })
      .finally(() => {
        setLoading(false);
      });
  }, []);

  if (loading) return <p className="p-4">Loading bookmarks...</p>;

  return (
    <div className="p-6">
      <h2 className="text-2xl font-semibold mb-6">Bookmarked Listings</h2>

      {failure&&<p role="alert">{failure}</p>}
      {bookmarks?.length>1 && <SourceReview key={bookmarks.map(x=>x.id+":"+x.updatedAt).join(",")} context={{area:"shortlist"}}/>}
      {Array.isArray(bookmarks) && bookmarks.length > 0 ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {bookmarks.map((prop, i) => {
            const details = prop.property_details || {};
            const {
              image = "https://lid.zoocdn.com/u/1200/900/7b41f3f501d1def2e91779f831fb1ed522363653.jpg:p",
              title,
              location,
              bedrooms,
              bathrooms,
              price,
            } = details;

            return (
              <div
                key={i}
                className="bg-white rounded-xl shadow-md overflow-hidden transition hover:shadow-lg"
              >
                <img
                  src={image}
                  alt={"Property"}
                  className="w-full h-48 object-cover"
                />
                <div className="p-4">
                  <h3 className="text-lg font-semibold text-gray-800 mb-1">
                    {title || "Untitled Property"}
                  </h3>
                  <p className="text-sm text-gray-500">
                    {location || "Unknown Location"}{" "}
                    {(bedrooms || bathrooms) && (
                      <>• {bedrooms || "?"} bed • {bathrooms || "?"} bath</>
                    )}
                  </p>
                  <p className="mt-2 text-ht-purple font-bold text-md">
                    £{price ? Number(price).toLocaleString() : "N/A"}
                  </p>
                  <details><summary>Shortlist options</summary>
                    <form onSubmit={e=>{e.preventDefault();change(prop.id,"charges",Number(e.currentTarget.elements.charge.value))}}>
                      <label>Confirmed annual service charge (£)<input key={prop.id} className="border rounded p-2 w-full" name="charge" required type="number" min="0" step="0.01" defaultValue={details.ownerAnnualGBP??""}/></label>
                      <button className="underline min-h-11" type="submit">Save annual charge</button>
                    </form>
                    <button className="underline min-h-11" type="button" onClick={()=>change(prop.id,"discard")}>Remove from shortlist</button>
                  </details>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <p>No bookmarks found.</p>
      )}
    </div>
  );
};

export default MyBookmarks;
