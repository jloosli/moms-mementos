import MembersArea from "../../components/MembersArea";
import { useAdminData } from "./adminContext";

/** /e/:slug/admin/members — Members, Invites and Family Groups. */
export default function MembersAdminArea() {
  const { estate } = useAdminData();
  return <MembersArea estate={estate} />;
}
