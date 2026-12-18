# Licensing and attribution

GeoPilot original source and artwork © 2026 chengxuanwang83-ai, licensed under the [GNU General Public License, version 3 or later](LICENSE). No warranty is provided. The source repository does not commit Windows installers or Python runtimes; prebuilt Windows x64 packages bundle the official Python 3.12.10 embeddable runtime and `ThirdPartyNotices.txt`.

## Adapted source

[backend/convert.py](backend/convert.py) is an adaptation of the BD-09 conversion function from [iOSRealRun-cli-17, run.py](https://github.com/iOSRealRun/iOSRealRun-cli-17/blob/083f8ec6ddfe558edb48f054222f109673a2f0e6/run.py). The conversion was extracted, formatted and integrated at the TXT import boundary. This file remains under the [Mozilla Public License 2.0](backend/LICENSE). The license file in backend accompanies this module and does not replace the license on original GeoPilot files.

## Dependencies and services

- [pymobiledevice3](https://github.com/doronz88/pymobiledevice3), pinned to 9.11.1, GPL-3.0-or-later. The Python dependency list is in [requirements-lock.txt](requirements-lock.txt).
- The optional phone script bundles [@noble/ciphers](https://github.com/paulmillr/noble-ciphers). Include its [MIT copyright and permission notice](noble-LICENSE.txt) with copies.
- React, Leaflet, MapLibre GL JS, the MapLibre Leaflet plugin, Lucide, QRCode, Tauri and other dependencies retain their own licenses. See [package-lock.json](package-lock.json) and [Cargo.lock](src-tauri/Cargo.lock) for versions. Recheck the actual dependency tree and notices before redistributing a compiled application.
- The preview uses [OpenFreeMap](https://openfreemap.org/) and [OpenMapTiles](https://openmaptiles.org/), with data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). Map data, imagery and names remain subject to their own terms.
- Check the [tile policy](https://operations.osmfoundation.org/policies/tiles/) and [Nominatim policy](https://operations.osmfoundation.org/policies/nominatim/) before deploying at scale. Use an appropriate independent endpoint for heavier traffic. No offline map data is supplied.

GeoPilot is independent of Apple, the upstream projects and any school.
