import { createTimer } from "../util/hooks";
import { displayText } from "../util/localization";
import { fbcSettings } from "../util/settings";
import { waitFor, fbcChatNotify, fbcNotify } from "../util/utils";
import { registerSocketListener } from "./appendSocketListenersToInit";
import { BCXgetRuleState } from "./hookBcx";

export default async function friendPresenceNotifications() {
  await waitFor(() => !!Player && ServerSocket && ServerIsConnected);

  function checkFriends() {
    if (!fbcSettings.friendPresenceNotifications && !fbcSettings.instantMessenger) {
      return;
    }
    if (CurrentScreen === "FriendList" || CurrentScreen === "Relog" || CurrentScreen === "Login") {
      return;
    }
    ServerSend("AccountQuery", { Query: "OnlineFriends" });
  }
  createTimer(checkFriends, 20000);

  /** @type {Friend[]} */
  let lastFriends = [];
  registerSocketListener(
    "AccountQueryResult",
    /**
     * @param {ServerAccountQueryResponse} data
     * @returns {string}
     */
    data => {
      if (CurrentScreen === "FriendList" || CurrentScreen === "Relog" || CurrentScreen === "Login") {
        return;
      }
      if (!fbcSettings.friendPresenceNotifications) {
        return;
      }
      if (data.Query !== "OnlineFriends") {
        return;
      }
      const friendMemberNumbers = data.Result.map(f => f.MemberNumber),
        offlineFriends = lastFriends.map(f => f.MemberNumber).filter(f => !friendMemberNumbers.includes(f)),
        onlineFriends = friendMemberNumbers.filter(f => !lastFriends.some(ff => ff.MemberNumber === f));
      const inChat = fbcSettings.friendNotificationsInChat && CurrentScreen === "ChatRoom";
      const rule = inChat && Player.GetBlindLevel() >= 3 ? BCXgetRuleState("alt_hide_friends") : null;
      const allowed = rule?.isEnforced ? (rule.customData?.allowedMembers ?? []) : null;

      /**
       * @param {Friend} friend
       * @returns {string} The label for this notification.
       */
      function formatFriend({ MemberNumber, MemberName }) {
        if (allowed && !allowed.includes(MemberNumber)) {
          return "Someone (######)";
        }
        return `${MemberName} (${MemberNumber})`;
      }

      if (onlineFriends.length) {
        const list = data.Result.filter(f => onlineFriends.includes(f.MemberNumber))
          .map(formatFriend)
          .join(", ");
        if (inChat) {
          fbcChatNotify(displayText("Now online: $list", { $list: list }));
        } else {
          fbcNotify(displayText("Now online: $list", { $list: list }), { duration: 5000, openFriendlist: true });
        }
      }
      if (fbcSettings.friendOfflineNotifications && offlineFriends.length) {
        const list = lastFriends
          .filter(f => offlineFriends.includes(f.MemberNumber))
          .map(formatFriend)
          .join(", ");
        if (inChat) {
          fbcChatNotify(displayText("Now offline: $list", { $list: list }));
        } else {
          fbcNotify(displayText("Now offline: $list", { $list: list }), { duration: 5000, openFriendlist: true });
        }
      }
      lastFriends = data.Result;
    }
  );
}
