# To do

- **Bank: the model's own glass.** The hall model's glass (teller windows, the revolving door) counts as solid in the bank's
  collision (tools/bank_kit.py voxels every triangle), so it stops bullets and takes an ordinary bullet hole. Make it act like the
  panes the game adds (public/js/core/maps/bank-glass.js): bullets pass, a starred hole marks it. Likely: leave the model's glass
  materials out of the collision run and add them as 'glass' boxes instead. (Noted 30 Nov 2026.)
