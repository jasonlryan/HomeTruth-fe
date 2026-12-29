export default function SavedItemLimit({ quota, onClose }) {
  if (!quota) return null;
  return (
    <div className="fixed inset-0 z-50 bg-black/30 flex items-center justify-center">
      <div role="dialog" aria-labelledby="saved-limit-title"
        className="bg-white rounded-2xl shadow-xl max-w-sm w-full p-6 text-center">
        <h2 id="saved-limit-title" className="text-lg font-semibold text-gray-900 mb-2">
          Saved item limit reached
        </h2>
        <p className="text-sm text-gray-600 mb-6">
          You’ve used {quota.used} of {quota.limit} places. Saved answers and budget calculations share this limit.
        </p>
        <button onClick={onClose} className="bg-ht-cyan text-white px-4 py-2 rounded-md">Close</button>
      </div>
    </div>
  );
}
