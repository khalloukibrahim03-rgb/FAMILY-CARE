// Safety net: any URL the router cannot match (stale deep link, bare scheme
// launch such as familycare:///) goes to the app root instead of showing
// Expo Router's raw "Unmatched Route" screen. The protected layout then sends
// the user to sign-in, onboarding or the dashboard as appropriate.
import { Redirect } from "expo-router";

export default function NotFoundRedirect() {
  return <Redirect href="/" />;
}
