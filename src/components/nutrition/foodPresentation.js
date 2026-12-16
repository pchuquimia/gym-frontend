export const foodEmoji = (name = "") => {
  const text = name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
  const options = [
    [/pollo|pechuga|pavo|chicken|turkey/, "🍗"],
    [/\b(pan|bread|tostada|baguette|panqueque)/, "🍞"],
    [
      /\b(carne|bistec|lomo|costilla|res|cerdo|beef|pork|steak|hamburguesa)/,
      "🥩",
    ],
    [/huevo|clara|egg/, "🥚"],
    [/arroz|rice|quinua|quinoa/, "🌾"],
    [/avena|oat|cereal/, "🌾"],
    [/leche|milk/, "🥛"],
    [/yogur|yogurt/, "🥛"],
    [/platano|banana/, "🍌"],
    [/manzana|apple/, "🍎"],
    [/naranja|orange/, "🍊"],
    [/pera|pear/, "🍐"],
    [/fresa|strawberry/, "🍓"],
    [/pina|pineapple/, "🍍"],
    [/uva|grape/, "🍇"],
    [/tomate|tomato/, "🍅"],
    [/zanahoria|carrot/, "🥕"],
    [/pepino|cucumber/, "🥒"],
    [/maiz|corn/, "🌽"],
    [/cafe|coffee/, "☕"],
    [/chocolate/, "🍫"],
    [/aguacate|palta|avocado/, "🥑"],
    [/pescado|salmon|atun|fish|tuna/, "🐟"],
    [/papa|patata|potato/, "🥔"],
    [/brocoli|broccoli/, "🥦"],
    [/ensalada|verdura|salad|vegetable/, "🥗"],
    [/frijol|lenteja|bean|lentil/, "🫘"],
    [/almendra|nuez|mani|nut|almond/, "🥜"],
    [/aceite|oil/, "🫒"],
    [/queso|cheese/, "🧀"],
    [/pasta|fideo/, "🍝"],
  ];
  return options.find(([pattern]) => pattern.test(text))?.[1] || "🍽️";
};

export const displayNutrient = (value) =>
  value === "" || value == null || !Number.isFinite(Number(value))
    ? "—"
    : new Intl.NumberFormat("es", { maximumFractionDigits: 1 }).format(
        Number(value),
      );

export const blankNutritionFood = () => ({
  name: "",
  quantity: "",
  calories: "",
  protein: "",
  carbs: "",
  fat: "",
});
