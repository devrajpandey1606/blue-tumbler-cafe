// ---------- Edit your menu, prices and hours here ----------
const MENU = {
  Coffee: [["Espresso", 90, "Short and strong, with golden crema"], ["Cappuccino", 150, "Espresso, steamed milk and thick foam", "cappuccino"], ["Cafe latte", 160, "More milk, a little foam"], ["Cold coffee", 180, "Blended with milk and ice", "cold-coffee"]],
  "Tea and coolers": [["Masala chai", 60, "Tea, milk and whole spices", "chai"], ["Green tea", 80, "Light and unsweetened"], ["Lime soda", 90, "Fresh lime over cold soda", "lime-soda"], ["Hot chocolate", 170, "Dark cocoa with foam"]],
  Food: [["Grilled veg sandwich", 160, "Toasted, cut in two"], ["Paneer wrap", 190, "Warm flatbread, spiced paneer"], ["French fries", 130, "Hot and salted"], ["Pasta in white sauce", 240, "Creamy, made to order"]],
  Desserts: [["Brownie", 140, "Dense and dark"], ["Cheesecake slice", 220, "Chilled"], ["Banana bread", 120, "Baked every morning"]]
};
// What each pop-up says: [description, speciality]
const ABOUT = {
  "Espresso": ["A short, strong shot with a thin golden cream on top. Bold, a little sweet and gone in three sips.", "We serve it in a clear glass, so you can watch the crema settle before you drink."],
  "Cappuccino": ["Espresso under steamed milk and a thick cap of foam. Rich at the bottom, soft at the top.", "It comes in three clear layers. Sip through the foam first, and stir only if you want to."],
  "Cafe latte": ["A shot of espresso stretched with plenty of steamed milk and a little foam. Smooth and mild.", "The gentlest coffee we make, and the one to pick if you usually find coffee too bitter."],
  "Cold coffee": ["Espresso blended with cold milk and ice until it turns thick and frothy, with cocoa on top.", "Blended fresh for each glass, never poured from a jug, so the froth holds to the last sip."],
  "Masala chai": ["Black tea simmered with milk, ginger, cardamom and cinnamon. Warm, spicy and comforting.", "The spices are whole and go into the pan with the tea, so the flavour is deep instead of dusty."],
  "Green tea": ["Light, clean and unsweetened, brewed for just a few minutes.", "We use water below boiling, which keeps it fresh and stops it turning bitter."],
  "Lime soda": ["Fresh lime squeezed over cold soda with mint and plenty of ice. Have it sweet, salted or both.", "The lime is cut when you order, so it tastes sharp and bright. Our best answer to a hot afternoon."],
  "Hot chocolate": ["Dark cocoa melted slowly into hot milk and finished with foam.", "It is thick and less sweet than most, so the chocolate comes first."],
  "Grilled veg sandwich": ["Peppers, onion, tomato and cheese pressed between buttered slices and cut in two.", "Grilled until the edges go crisp and the cheese runs. Good with masala chai."],
  "Paneer wrap": ["Spiced paneer, onion and mint chutney rolled in a warm flatbread.", "The paneer is charred on the pan first, so it stays smoky outside and soft inside."],
  "French fries": ["Hot, salted and cooked to order.", "Fried twice, which keeps them crisp until the end of the plate."],
  "Pasta in white sauce": ["Pasta in a creamy sauce with vegetables, black pepper and herbs.", "The sauce is made in the pan for your plate, so give us about fifteen minutes."],
  "Brownie": ["Dense, dark and soft in the middle, with a thin crackled top.", "Ask for it warm. It goes well with an espresso."],
  "Cheesecake slice": ["Chilled, creamy cheesecake on a buttery biscuit base.", "Baked and rested overnight, which gives it a clean slice and a smooth middle."],
  "Banana bread": ["Moist banana loaf with a caramel crust, cut thick.", "Baked every morning with very ripe bananas, so it needs less sugar."]
};
const SHOWN = {
  "Espresso": "espresso", "Cappuccino": "cappuccino", "Cafe latte": "latte", "Cold coffee": "cold-coffee",
  "Masala chai": "chai", "Green tea": "green-tea", "Lime soda": "lime-soda", "Hot chocolate": "hot-chocolate",
  "Grilled veg sandwich": "veg-sandwich", "Paneer wrap": "paneer-wrap", "French fries": "fries", "Pasta in white sauce": "pasta",
  "Brownie": "brownie", "Cheesecake slice": "cheesecake", "Banana bread": "banana-bread"
};
const HOURS = { week: [8, 22], weekend: [9, 23] }, ZONE = "Asia/Kolkata";

// How drinks are served. extra: rupees added to the menu price
const SERVE = {
  drinks: ["Coffee", "Tea and coolers"],
  sizes: { small: { name: "Small", extra: 0 }, large: { name: "Large", extra: 30 } },
  vessels: { glass: { name: "Glass" }, cup: { name: "Cup" }, plastic: { name: "Plastic cup" } },
  extras: { ginger: "Ginger", cardamom: "Cardamom", lemon: "Lemon", honey: "Honey" },
  extrasFor: ["Masala chai", "Green tea", "Lime soda"]
};

// Put your own page addresses here
const SOCIALS = [
  { name: "Instagram", url: "https://www.instagram.com/", icon: "M7 2h10a5 5 0 0 1 5 5v10a5 5 0 0 1-5 5H7a5 5 0 0 1-5-5V7a5 5 0 0 1 5-5ZM12 7.500a4.500 4.500 0 1 0 0 9 4.500 4.500 0 0 0 0-9ZM17.400 6.500v.1" },
  { name: "Facebook", url: "https://www.facebook.com/", icon: "M14 22v-8h3l1-4h-4V8a1.500 1.500 0 0 1 1.500-1.500H18V3h-3a5 5 0 0 0-5 5v2H7v4h3v8Z" },
  { name: "WhatsApp", url: "https://www.whatsapp.com/", icon: "M3 21l1.300-4.600A9 9 0 1 1 7.700 19.800ZM8.500 8.500c0 4 3 7 7 7l1-2-2.300-1.200-1 1a5 5 0 0 1-2.500-2.500l1-1-1.200-2.300Z" },
  { name: "YouTube", url: "https://www.youtube.com/", icon: "M5 5h14a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H5a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3ZM10 9v6l5-3Z" }
];

if (typeof module !== "undefined") module.exports = { MENU, HOURS, ZONE, SERVE };
