'use strict';

/**
 * Initial menu. Every dish uses a photo that ships with the repository in
 * /images, so the demo has no external image dependencies.
 * Prices are in Egyptian pounds (EGP) and include 14% VAT.
 */

const CATEGORIES = [
  { slug: 'sandwiches', name: 'Sandwiches & Burgers', sort_order: 1 },
  { slug: 'pizza-pasta', name: 'Pizza & Pasta', sort_order: 2 },
  { slug: 'mains', name: 'Main Courses', sort_order: 3 },
  { slug: 'desserts', name: 'Desserts & Bakery', sort_order: 4 },
  { slug: 'drinks', name: 'Drinks', sort_order: 5 }
];

const ITEMS = [
  {
    category: 'sandwiches',
    name: 'Classic Cheeseburger',
    description:
      '180g beef patty, aged cheddar, lettuce, tomato, pickles and our signature burger sauce in a toasted brioche bun.',
    price: 185,
    image: 'images/buger.jpg',
    badge: 'Best seller',
    is_featured: 1
  },
  {
    category: 'sandwiches',
    name: 'Club Sandwich',
    description:
      'Triple-decker with roast chicken, smoked turkey, bacon, egg and tomato. Served with skin-on fries.',
    price: 175,
    image: 'images/gallary_1.jpg',
    badge: null,
    is_featured: 0
  },
  {
    category: 'sandwiches',
    name: 'Grilled Chicken Sandwich',
    description:
      'Marinated chicken breast, melted cheese, lettuce and tomato in a soft roll, with a side of house sauce.',
    price: 165,
    image: 'images/sandwich.jpg',
    badge: null,
    is_featured: 0
  },
  {
    category: 'sandwiches',
    name: 'Beef Hot Dogs',
    description:
      'Two grilled beef sausages, caramelized onions, mustard and crispy shallots in soft buns.',
    price: 145,
    image: 'images/Hot_dog.jpg',
    badge: null,
    is_featured: 0
  },

  {
    category: 'pizza-pasta',
    name: 'House Pizza',
    description:
      'San Marzano tomato, fior di latte mozzarella, peppers, olives and oregano on a 24-hour dough.',
    price: 195,
    image: 'images/pizza.jpg',
    badge: null,
    is_featured: 1
  },
  {
    category: 'pizza-pasta',
    name: 'Garden Veggie Pizza',
    description:
      'Tomato base, mozzarella, zucchini, red onion, mushrooms and fresh basil. Vegetarian.',
    price: 175,
    image: 'images/gallary_5.jpg',
    badge: 'Vegetarian',
    is_featured: 0
  },
  {
    category: 'pizza-pasta',
    name: 'Beef Lasagna',
    description:
      'Layered pasta, slow-cooked beef ragu, bechamel and mozzarella, baked to order in its own dish.',
    price: 225,
    image: 'images/lasagna.webp',
    badge: 'Chef pick',
    is_featured: 1
  },
  {
    category: 'pizza-pasta',
    name: 'Chicken Penne',
    description:
      'Penne in a spiced tomato sauce with grilled chicken, chilli flakes and parmesan.',
    price: 185,
    image: 'images/pasta.jpg',
    badge: 'Spicy',
    is_featured: 0
  },

  {
    category: 'mains',
    name: 'Chicken Biryani',
    description:
      'Basmati rice layered with spiced chicken, saffron, fried onion and mint raita on the side.',
    price: 210,
    image: 'images/biryani.webp',
    badge: 'Spicy',
    is_featured: 1
  },
  {
    category: 'mains',
    name: 'Garden Chicken Salad',
    description:
      'Grilled chicken, mixed leaves, roasted peppers, olives and cherry tomatoes with a lemon dressing.',
    price: 160,
    image: 'images/Food-Plate.png',
    badge: 'Fresh',
    is_featured: 1
  },

  {
    category: 'desserts',
    name: 'Pancake Stack',
    description:
      'Three thick pancakes layered with vanilla cream, finished with caramel and toasted nuts.',
    price: 95,
    image: 'images/cake.jpg',
    badge: 'Best seller',
    is_featured: 1
  },
  {
    category: 'desserts',
    name: 'Berry Pancakes',
    description:
      'Buttermilk pancakes with mixed berries, icing sugar and maple syrup on the side.',
    price: 95,
    image: 'images/gallary_6.jpg',
    badge: null,
    is_featured: 0
  },
  {
    category: 'desserts',
    name: 'Chocolate Chip Muffin',
    description:
      'Baked every morning, loaded with dark chocolate chips. Served warm from the oven.',
    price: 55,
    image: 'images/Spanchi.jpg',
    badge: 'Vegetarian',
    is_featured: 0
  },
  {
    category: 'desserts',
    name: 'Chocolate Cupcakes',
    description:
      'Two chocolate cupcakes with cocoa sponge and a swirl of chocolate buttercream.',
    price: 70,
    image: 'images/gallary_3.jpg',
    badge: null,
    is_featured: 0
  },
  {
    category: 'desserts',
    name: 'Vanilla Cupcakes',
    description:
      'Two vanilla cupcakes with blue buttercream, made fresh in our pastry kitchen.',
    price: 70,
    image: 'images/gallary_2.jpg',
    badge: 'Vegetarian',
    is_featured: 0
  },
  {
    category: 'desserts',
    name: 'Vanilla Bean Ice Cream',
    description:
      'Three scoops of Madagascan vanilla bean ice cream with a warm berry compote.',
    price: 75,
    image: 'images/ice_cream.jpg',
    badge: 'Vegetarian',
    is_featured: 0
  },
  {
    category: 'desserts',
    name: 'Dark Chocolate Truffles',
    description:
      'A plate of hand-rolled 70% chocolate truffles - the perfect finish with an espresso.',
    price: 85,
    image: 'images/chocolate.jpg',
    badge: 'Vegetarian',
    is_featured: 0
  },

  {
    category: 'drinks',
    name: 'Fresh Juice Trio',
    description:
      'Three glasses of juice pressed to order - orange, mango and mixed berry. No added sugar.',
    price: 90,
    image: 'images/juse.jpg',
    badge: 'Fresh',
    is_featured: 0
  },
  {
    category: 'drinks',
    name: 'Iced Chocolate Shake',
    description:
      'Cold chocolate milk blended with vanilla ice cream and finished with cocoa dust.',
    price: 75,
    image: 'images/chocolate_Drink.jpg',
    badge: null,
    is_featured: 0
  }
];

module.exports = { CATEGORIES, ITEMS };
