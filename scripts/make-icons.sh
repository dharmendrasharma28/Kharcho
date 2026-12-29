#!/bin/sh
# Regenerates the PNG icons. Needs ImageMagick 7. Keep the shape in step with public/favicon.svg.
set -e
cd "$(dirname "$0")/../public"
GLYPH="M 164,136 L 348,136 M 164,214 L 348,214 M 164,136 L 222,136 C 322,136 322,292 222,292 L 164,292 L 300,392"

# icon <background> <size> <file>
icon() {
  magick -size 2048x2048 xc:none -scale 100% \
    -draw "scale 4,4 fill #0b4f4a stroke none $1 fill none stroke #f7ad19 stroke-width 40 stroke-linecap round stroke-linejoin round path '$GLYPH'" \
    -resize "$2x$2" "$3"
}
ROUNDED="roundrectangle 0,0 511.8,511.8 112,112"
# Phones apply their own corner shape, so these fill the whole square.
SQUARE="rectangle -1,-1 513,513"
icon "$ROUNDED" 512 icon-512.png &
icon "$ROUNDED" 192 icon-192.png &
icon "$SQUARE" 512 icon-maskable-512.png &
icon "$SQUARE" 180 apple-touch-icon.png &
wait
