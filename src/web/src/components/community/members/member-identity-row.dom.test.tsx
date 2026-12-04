import { describe, expect, it } from "vitest"
import { render } from "@/test/react-dom-harness"
import { MemberIdentityRow } from "./member-identity-row"

describe("MemberIdentityRow", () => {
  it("marks bots next to the name and leaves humans unmarked", () => {
    const bot = render(<MemberIdentityRow name="Helper" avatarLabel="H" bot />)
    expect(bot.getByLabelText("Bot")).toHaveAttribute("data-member-bot-mark")
    bot.unmount()

    const human = render(<MemberIdentityRow name="Alice" avatarLabel="A" />)
    expect(human.container.querySelector("[data-member-bot-mark]")).toBeNull()
  })
})
