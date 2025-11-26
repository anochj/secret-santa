export default {
	Welcome: {
		template:
			"Hi {{NAME}} 🎄 Welcome to the Secret Santa event. We are happy you are joining us. Get ready for some fun and surprises",
		variables: ["NAME"] as const,
	},

	GifteeReassignment: {
		template:
			"Hi {{NAME}} 🎄 Quick update. Your Secret Santa person has changed. You are now buying a gift for {{GIFTEE_NAME}} 😊 {{GIFTEE_WISHLIST}}. ",
		variables: ["NAME", "GIFTEE_NAME", "GIFTEE_WISHLIST"] as const,
	},

	GifteeAssignment: {
		template:
			"Hi {{NAME}} 🎄 Your Secret Santa person is {{GIFTEE_NAME}} 😊 {{GIFTEE_WISHLIST}}. ",
		variables: ["NAME", "GIFTEE_NAME", "GIFTEE_WISHLIST"] as const,
	},

	GifteeWishlist: {
		template: "Here is {{GIFTEE_NAME}}'s wishlist: 🎁 {{GIFTEE_WISHLIST}}.",
		variables: ["GIFTEE_NAME", "GIFTEE_WISHLIST"] as const,
	},

	GifteeUpdatedWishlist: {
		template:
			"{{GIFTEE_NAME}} has updated their wishlist: 🎁 {{GIFTEE_WISHLIST}}.",
		variables: ["GIFTEE_NAME", "GIFTEE_WISHLIST"] as const,
	},
};
