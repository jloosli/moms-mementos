import EstateSettingsForm from "../../components/EstateSettingsForm";
import ListsManager from "../../components/ListsManager";
import { useAdminData } from "./adminContext";

/** /e/:slug/admin/settings — Estate name, welcome note, Categories and Locations. */
export default function SettingsArea() {
  const { estate, lists, items } = useAdminData();
  return (
    <>
      <h2 className="text-2xl font-bold text-gray-900 mb-4">Settings</h2>
      <EstateSettingsForm estate={estate} />
      <h3 className="text-xl font-bold text-gray-900 mt-10 mb-4">Categories &amp; Locations</h3>
      <ListsManager estateId={estate.id} lists={lists} items={items} />
    </>
  );
}
