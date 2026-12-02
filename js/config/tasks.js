/** Everyday tasks. `pic` is a file in vendor/twemoji. The first option of each step is the correct one. */
const step = (prompt, right, ...wrong) => ({
  prompt,
  options: [{ text: right[0], pic: right[1], correct: true }, ...wrong.map(([text, pic, hint]) => ({ text, pic, hint }))],
});

export const TASKS = [
  {
    id: 'make_tea', name: 'Make tea',
    steps: [
      step('You want to make tea. What do you need first?', ['Teapot', '1fad6'],
        ['Fork', '1f374', 'A fork cannot hold hot water.'], ['Plate', '1f37d', 'A plate cannot hold hot water.']),
      step('What do you put in the teapot?', ['Water', '1f4a7'],
        ['Juice', '1f9c3', 'Tea is made with water.'], ['Ice', '1f9ca', 'Tea needs hot water, not ice.']),
      step('What gives the tea its taste?', ['Tea leaves', '1f343'],
        ['Bread', '1f35e', 'Bread does not go in tea.'], ['Soap', '1f9fc', 'Soap is for washing.']),
      step('Where do you pour the tea?', ['Cup', '2615'],
        ['Frying pan', '1f373', 'A pan is for cooking.'], ['Shoe', '1f45f', 'A shoe is for your foot.']),
    ],
  },
  {
    id: 'brush_teeth', name: 'Brush teeth',
    steps: [
      step('You want to brush your teeth. What do you pick up?', ['Toothbrush', '1faa5'],
        ['Comb', '1faae', 'A comb is for your hair.'], ['Spoon', '1f944', 'A spoon is for eating.']),
      step('What do you put on the toothbrush?', ['Toothpaste', '1f9f4'],
        ['Milk', '1f95b', 'Milk is for drinking.'], ['Bread', '1f35e', 'Bread is for eating.']),
      step('You have finished brushing. What do you use to rinse?', ['Water', '1f6b0'],
        ['Juice', '1f9c3', 'Rinse with plain water.'], ['Tea', '2615', 'Rinse with plain water.']),
      step('Your face is wet. What do you use to dry it?', ['Tissue', '1f9fb'],
        ['Shoe', '1f45f', 'A shoe is for your foot.'], ['Book', '1f4d6', 'A book is for reading.']),
    ],
  },
  {
    id: 'go_out', name: 'Get ready to go out',
    steps: [
      step('You are getting dressed. What do you put on first?', ['Shirt', '1f455'],
        ['Shoes', '1f45f', 'Shoes go on later.'], ['Hat', '1f452', 'A hat goes on later.']),
      step('What do you put on your feet before your shoes?', ['Socks', '1f9e6'],
        ['Soap', '1f9fc', 'Soap is for washing.'], ['Hat', '1f452', 'A hat goes on your head.']),
      step('Now what do you put on your feet?', ['Shoes', '1f45f'],
        ['Cup', '2615', 'A cup is for drinking.'], ['Book', '1f4d6', 'A book is for reading.']),
      step('What do you need to lock the door?', ['Key', '1f511'],
        ['Hammer', '1f528', 'A hammer does not lock a door.'], ['Spoon', '1f944', 'A spoon is for eating.']),
      step('How do you leave the house?', ['Door', '1f6aa'],
        ['Bed', '1f6cf', 'A bed is for sleeping.'], ['Television', '1f4fa', 'A television is for watching.']),
    ],
  },
];
