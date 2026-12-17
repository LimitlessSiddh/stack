import { LargeTitle } from "../phone-ui.js";
import type { PageProps } from "../PhoneApp.js";
import type { IdeasView } from "../tabs.js";

export function PhoneIdeas(_: PageProps & { view: IdeasView }) {
  return <LargeTitle title="Ideas" />;
}
