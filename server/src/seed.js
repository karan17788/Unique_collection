import { Product } from './models.js'
import { config } from './config.js'

const image = (id) => `https://images.unsplash.com/${id}?auto=format&fit=crop&w=900&h=1150&q=85`
const baseSamples = [
  { name: 'Linen Blend Relaxed Shirt', category: "Men's Fashion", price: 1499, originalPrice: 2199, badge: '', sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Sage', 'Ivory'], stock: 18, description: 'An easy, airy layer in a natural linen blend. Cut with a relaxed shape for everyday ease.', images: [image('photo-1596755094514-f87e34085b2c'), image('photo-1602810318383-e386cc2a3ccf')] },
  { name: 'Everyday Cotton Tee', category: 'T-Shirts', price: 699, originalPrice: 999, badge: 'JUST IN', sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Off white', 'Olive', 'Black'], stock: 32, description: 'A dependable wardrobe staple made from soft, breathable cotton with a clean crew neckline.', images: [image('photo-1521572163474-6864f9cf17ab'), image('photo-1503342217505-b0a15ec3261c')] },
  { name: 'The Weekend Co-ord', category: "Women's Fashion", price: 2299, originalPrice: 3299, badge: '30% OFF', sizes: ['S', 'M', 'L', 'XL'], colors: ['Clay', 'Cream'], stock: 12, description: 'A beautifully relaxed two-piece for slow mornings, city days and everything in between.', images: [image('photo-1483985988355-763728e1935b'), image('photo-1539109136881-3be0616acf4b')] },
  { name: 'Straight Fit Denim', category: 'Jeans', price: 1899, originalPrice: 2499, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Indigo', 'Washed blue'], stock: 9, description: 'A timeless straight-leg silhouette in comfortable, durable denim. Made to wear on repeat.', images: [image('photo-1542272604-787c3835535d'), image('photo-1541099649105-f69ad21f3246')] },
  { name: 'Printed Day Dress', category: 'Dresses', price: 1799, originalPrice: 2599, badge: '', sizes: ['S', 'M', 'L', 'XL'], colors: ['Botanical print'], stock: 14, description: 'An effortless day dress with a flattering drape and a print that feels like sunshine.', images: [image('photo-1515886657613-9f3515b0c78f'), image('photo-1496747611176-843222e1e57c')] },
  { name: 'Textured Overshirt', category: 'Shirts', price: 1599, originalPrice: 2299, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Stone', 'Forest'], stock: 7, description: 'A versatile textured shirt that works just as well layered as it does worn on its own.', images: [image('photo-1598033129183-c4f50c736f10'), image('photo-1618354691373-d851c5c3a990')] },
  { name: 'Little Explorer Set', category: "Kids' Fashion", price: 1199, originalPrice: 1699, badge: 'NEW', sizes: ['S', 'M', 'L'], colors: ['Sand', 'Sky'], stock: 11, description: 'Soft, movement-ready pieces for little adventures, made with comfort in mind.', images: [image('photo-1519238263530-99bdd11df2ea'), image('photo-1503919005314-30d93d07d823')] },
  { name: 'Soft Knit Layer', category: 'Winter Wear', price: 2099, originalPrice: 2999, badge: '30% OFF', sizes: ['S', 'M', 'L', 'XL'], colors: ['Oat', 'Charcoal'], stock: 6, description: 'A cozy knit layer with a soft hand feel, perfect for cool evenings and easy layering.', images: [image('photo-1576566588028-4147f3842f27'), image('photo-1618354691229-88d47f285158')] },
]

const demoProducts = [
  { name: 'Premium Black Oversized T-Shirt', category: "Men's Fashion", sku: 'UC-DEMO-MEN-001', price: 599, originalPrice: 999, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Black'], stock: 28, featured: true, images: [image('photo-1618453292459-53424b66bb6a')], description: 'A relaxed black cotton-look tee with an easy oversized fit, dropped shoulders and a clean crew neckline.', seedKey: 'demo-men-black-oversized-tee' },
  { name: 'Classic White Casual Shirt', category: "Men's Fashion", sku: 'UC-DEMO-MEN-002', price: 899, originalPrice: 1499, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['White'], stock: 20, featured: false, images: [image('photo-1665251117419-31b511ce2be3')], description: 'A crisp everyday button-front shirt with a neat collar and a versatile, comfortable fit.', seedKey: 'demo-men-white-casual-shirt' },
  { name: "Men's Blue Denim Jeans", category: "Men's Fashion", sku: 'UC-DEMO-MEN-003', price: 1299, originalPrice: 1999, sizes: ['30', '32', '34', '36', '38'], colors: ['Indigo', 'Washed blue'], stock: 24, featured: true, images: [image('photo-1746591847545-33d872de8411')], description: 'Everyday blue denim with a comfortable straight fit, classic five-pocket styling and subtle washes.', seedKey: 'demo-men-blue-denim-jeans' },
  { name: 'Premium Polo T-Shirt', category: "Men's Fashion", sku: 'UC-DEMO-MEN-004', price: 699, originalPrice: 1199, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Black', 'Navy'], stock: 19, featured: true, images: [image('photo-1625910513399-c9fcba54338c')], description: 'A polished short-sleeve polo with a classic collar and an easy shape for smart-casual days.', seedKey: 'demo-men-premium-polo' },
  { name: "Men's Casual Cotton Shirt", category: "Men's Fashion", sku: 'UC-DEMO-MEN-005', price: 999, originalPrice: 1599, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Sage', 'Sand'], stock: 17, featured: false, images: [image('photo-1744551358303-46edae8b374b')], description: 'A breathable cotton-look casual shirt with a relaxed collar and sleeves made for easy rolling.', seedKey: 'demo-men-casual-cotton-shirt' },
  { name: "Men's Black Cargo Pants", category: "Men's Fashion", sku: 'UC-DEMO-MEN-006', price: 1199, originalPrice: 1899, sizes: ['30', '32', '34', '36', '38'], colors: ['Black'], stock: 15, featured: false, images: [image('photo-1548883354-7622d03aca27')], description: 'Utility-inspired black pants with a comfortable straight leg, practical pockets and an easy casual feel.', seedKey: 'demo-men-black-cargo-pants' },
  { name: "Men's Winter Hoodie", category: "Men's Fashion", sku: 'UC-DEMO-MEN-007', price: 1499, originalPrice: 2299, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Charcoal', 'Grey'], stock: 13, featured: true, images: [image('photo-1564557287817-3785e38ec1f5')], description: 'A soft-looking hooded layer with a comfortable everyday fit for cool-weather outfits.', seedKey: 'demo-men-winter-hoodie' },
  { name: "Men's Traditional Kurta", category: "Men's Fashion", sku: 'UC-DEMO-MEN-008', price: 1299, originalPrice: 1999, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Forest green'], stock: 14, featured: false, images: [image('photo-1727835523545-70ee992b5763')], description: 'A refined green traditional-style kurta with a clean silhouette for celebrations and relaxed gatherings.', seedKey: 'demo-men-traditional-kurta' },
  { name: 'Elegant Floral Kurti', category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-001', price: 799, originalPrice: 1299, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Blush floral'], stock: 21, featured: true, images: [image('photo-1741847639057-b51a25d42892')], description: 'A graceful floral kurti in soft pink tones, styled with an easy shape for everyday and occasion wear.', seedKey: 'demo-women-floral-kurti' },
  { name: "Women's Premium Western Top", category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-002', price: 599, originalPrice: 999, sizes: ['XS', 'S', 'M', 'L', 'XL'], colors: ['Ivory'], stock: 26, featured: false, images: [image('photo-1569951498313-24daa07497a8')], description: 'A polished off-shoulder inspired top with a clean finish that pairs easily with denim or skirts.', seedKey: 'demo-women-western-top' },
  { name: "Women's Black Palazzo", category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-003', price: 699, originalPrice: 1199, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Black'], stock: 18, featured: false, images: [image('photo-1715541448446-3369e1cc0ee9')], description: 'Flowing black palazzo-style trousers with a relaxed leg and versatile styling for day or evening.', seedKey: 'demo-women-black-palazzo' },
  { name: "Women's Casual Denim Jeans", category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-004', price: 999, originalPrice: 1599, sizes: ['26', '28', '30', '32', '34'], colors: ['Blue denim'], stock: 23, featured: false, images: [image('photo-1612458686752-c6e73d5ce2e7')], description: 'Easy-to-style blue denim jeans with a comfortable straight fit and classic five-pocket details.', seedKey: 'demo-women-denim-jeans' },
  { name: 'Elegant Party Wear Dress', category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-005', price: 1499, originalPrice: 2499, sizes: ['XS', 'S', 'M', 'L', 'XL'], colors: ['Maroon'], stock: 12, featured: true, images: [image('photo-1708534246055-d7b149acb731')], description: 'A rich maroon occasion dress with an elegant drape and a polished silhouette for special evenings.', seedKey: 'demo-women-party-dress' },
  { name: "Women's Cotton Suit Set", category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-006', price: 1299, originalPrice: 2199, sizes: ['S', 'M', 'L', 'XL', 'XXL'], colors: ['Rose pink'], stock: 16, featured: false, images: [image('photo-1780504863283-3157e6d141e1')], description: 'A coordinated traditional-style outfit in a soft rose palette, designed for comfortable all-day wear.', seedKey: 'demo-women-cotton-suit-set' },
  { name: "Women's Winter Sweater", category: "Women's Fashion", sku: 'UC-DEMO-WOMEN-007', price: 999, originalPrice: 1699, sizes: ['S', 'M', 'L', 'XL'], colors: ['Ivory'], stock: 15, featured: false, images: [image('photo-1672380300750-6294c5614695')], description: 'A cozy ivory knit-look sweater with a soft, easy silhouette for layering through cooler days.', seedKey: 'demo-women-winter-sweater' },
  { name: 'Kids Printed T-Shirt', category: "Kids' Fashion", sku: 'UC-DEMO-KIDS-001', price: 399, originalPrice: 699, sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'], colors: ['Black', 'White'], stock: 30, featured: false, images: [image('photo-1604482858862-1db908a653e4')], description: 'A playful everyday kids tee with a cheerful printed look and a comfortable, movement-friendly fit.', seedKey: 'demo-kids-printed-tee' },
  { name: 'Boys Casual Shirt', category: "Kids' Fashion", sku: 'UC-DEMO-KIDS-002', price: 499, originalPrice: 899, sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'], colors: ['Navy', 'Blue'], stock: 22, featured: true, images: [image('photo-1529776292731-c2246c65df5a')], description: 'A smart-casual boys shirt with an easy fit, made for family outings and everyday adventures.', seedKey: 'demo-kids-boys-casual-shirt' },
  { name: 'Girls Floral Dress', category: "Kids' Fashion", sku: 'UC-DEMO-KIDS-003', price: 699, originalPrice: 1199, sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'], colors: ['Floral'], stock: 18, featured: false, images: [image('photo-1513791149369-f88da26c8e93')], description: 'A sweet occasion-ready girls dress with a light floral feel and a comfortable shape for play and parties.', seedKey: 'demo-kids-girls-floral-dress' },
  { name: 'Kids Denim Jeans', category: "Kids' Fashion", sku: 'UC-DEMO-KIDS-004', price: 599, originalPrice: 999, sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'], colors: ['Blue denim'], stock: 25, featured: false, images: [image('photo-1721637286605-ae9be19d681f')], description: 'Durable-looking blue denim jeans with a comfortable fit for school days, weekends and playtime.', seedKey: 'demo-kids-denim-jeans' },
  { name: 'Kids Winter Hoodie', category: "Kids' Fashion", sku: 'UC-DEMO-KIDS-005', price: 799, originalPrice: 1299, sizes: ['2-3Y', '4-5Y', '6-7Y', '8-9Y', '10-11Y'], colors: ['Mustard'], stock: 14, featured: false, images: [image('photo-1608764590269-94e55b257d8e')], description: 'A bright zip-front winter layer with a cozy hooded-jacket look for chilly mornings and outdoor play.', seedKey: 'demo-kids-winter-hoodie' },
]

export async function seedProducts() {
  if (config.nodeEnv === 'production') {
    const sampleKeys = baseSamples.map((product) => `starter-${slugify(product.name)}`)
    const legacySamples = baseSamples.map((product, index) => ({
      updateOne: {
        filter: {
          slug: slugify(product.name),
          category: product.category,
          price: product.price,
          originalPrice: product.originalPrice,
          images: product.images,
          sku: { $exists: false },
          isSample: { $ne: true },
        },
        update: { $set: { isSample: true, seedKey: sampleKeys[index] } },
      },
    }))
    await Product.bulkWrite(legacySamples)
    const result = await Product.updateMany({ isSample: true, active: { $ne: false } }, { $set: { active: false } })
    if (result.modifiedCount) console.log(`Disabled ${result.modifiedCount} sample products in the production catalog.`)
    return
  }

  if (!(await Product.exists())) {
    await Product.insertMany(baseSamples.map((product) => ({
      ...product,
      isSample: true,
      seedKey: `starter-${slugify(product.name)}`,
      slug: slugify(product.name),
    })))
    console.log('Seeded development starter catalog.')
  }

  const result = await Product.bulkWrite(demoProducts.map((product) => ({
    updateOne: {
      filter: { seedKey: product.seedKey },
      update: {
        $setOnInsert: {
          ...product,
          isSample: true,
          slug: slugify(product.name),
        },
      },
      upsert: true,
    },
  })))

  if (result.upsertedCount) console.log(`Seeded ${result.upsertedCount} demo products.`)
}

function slugify(value) {
  return value.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
}
