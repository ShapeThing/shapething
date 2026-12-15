import { _api } from "@iconify/react";
import { guardedFetch } from "@/helpers/requestGuard.ts";

// @iconify/react loads an icon's data from the Iconify API itself: through the request guard, so
// with enableExternalRequestApproval api.iconify.design is asked for like any other origin
// (helpers/requestGuard.ts). Every renderer widget imports Icon from here, so this runs first.
_api.setFetch(guardedFetch);

export { Icon } from "@iconify/react";
