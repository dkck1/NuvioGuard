# IP privacy and network isolation
**Goal:** streaming servers and scrapers should not learn your home/public ISP address or reach your home LAN. The plugin alone cannot accomplish this. Install no random proxy list, and do not forge X-Forwarded-For or other IP headers: TCP/TLS still exposes the real egress address, and forged headers may leak more information. NuvioGuard already strips those headers and denies literal IP addresses in plugin discovery and sanitized playback URLs. Hostname DNS rebinding remains outside the plugin's control.

## Strongest practical configuration for the user's Fire TV / OpenWrt router
Use an existing trusted WireGuard VPN (for example a provider account/profile you already own), not anonymous public proxies. Assign the Fire TV a dedicated VPN-only SSID/VLAN. The VPN gateway sees connection metadata and is a separate trust relationship. Use a stable gateway for an active video session; if you choose to rotate servers for privacy, reconnect between sessions, never per request, and do not use rotation to evade service controls.

Traffic path:
Fire TV → isolated guest/VPN SSID → OpenWrt firewall and policy routing → WireGuard tunnel → public Internet

### OpenWrt (25.x / firewall4) setup checklist
This is a manual guide, not a router configuration script. Back up the router configuration and work from another management device on the main LAN so a firewall mistake does not lock you out.
1. Install/import the trusted WireGuard client using your existing provider profile. Confirm a handshake and an assigned tunnel IP. Do not publish the profile or secret keys.
2. Create an isolated Wi-Fi network and interface (e.g. ngtv), on a non-overlapping subnet. Only connect the Fire TV to this network. Enable wireless client isolation if other devices share it.
3. Create a firewall zone for ngtv, default input/forward REJECT, output ACCEPT. Add narrowly scoped DHCP rules (and router DNS only if you have deliberately ensured that its upstream resolver is tunneled). Keep router management services and LAN inaccessible from this zone.
4. Put the WireGuard client interface in a dedicated VPN zone with masquerading as required by the provider. Permit forwarding **only ngtv → VPN zone**, and no ngtv → WAN, LAN, or other zones. Do not add ngtv to the existing LAN zone. This zone-level forwarding rule is the independent kill switch.
5. Configure OpenWrt's modern pbr package (and luci-app-pbr if available) with a policy matching the whole ngtv subnet and the WireGuard VPN interface. Enable strict enforcement. Check the provider profile's route/AllowedIPs settings; policy routing must cover all ngtv destinations, not just selected streaming domains. Keep the main LAN routing policy unchanged. PBR strict enforcement is a second fail-closed layer, not a replacement for the firewall.
6. DNS: Prefer a trusted resolver reached through the VPN; if the VPN provider supplies a private tunnel DNS address, advertise that directly to the ngtv clients and permit it only through the VPN zone. A router-level dnsmasq/DoH upstream must also be routed through the tunnel, otherwise the router can leak DNS even when clients are routed through VPN. Prevent fallback to ISP DNS. Same applies to DoT and app-specific DoH: all egress must remain tunnel-only.
7. IPv6: if the tunnel supports IPv6, route IPv6 through the tunnel and apply equivalent firewall rules. Otherwise disable IPv6 advertisement/DHCPv6 on ngtv and deny IPv6 forwarding from it instead of silently allowing the ISP IPv6 route.
8. Disable the Fire TV's automatic connection to other Wi-Fi/hotspots. Disable per-app VPN bypass/split tunneling if you use a device VPN instead. The router solution generally works across apps, including the player, not just plugins.

### Verify before use
- On the Fire TV, use a trusted browser or VPN provider's IP-check page; confirm the public IPv4 and IPv6 observed by the test are the VPN's, not the home ISP's. Checking the router itself alone is insufficient.
- Stream authorized media and confirm the VPN handshake/counters increase. Check DNS egress from the TV subnet.
- With a management device on the main LAN, temporarily stop the configured tunnel, keeping the Fire TV on ngtv. Confirm **all** TV Internet requests fail, including fresh browser connections and new media requests. Test IPv4, IPv6, DNS, reconnection and a router reboot. Restore the tunnel after testing. Verify the TV cannot open router management pages or reach another LAN device.
- If this fails, do not trust IP privacy; fix PBR/forwarding/IPv6/DNS configuration first. Do not disable firewall protections to restore playback.

Android phones/tablets: if supported by your VPN app and OS, enable Always-on VPN and Block connections without VPN. Fire OS / Android TV may expose different settings; use the router-level fail-closed approach if lockdown is unavailable.

## Remaining limits
A VPN cannot hide your identity from sites where you log in, prevent cookies or fingerprinting at the player/app level, or guarantee that hosts are trustworthy. The VPN itself sees egress metadata. Our plugin does not request your public IP, store your address, collect device identity, or verify the VPN with an extra tracking endpoint. The separate Nuvio playback engine is outside the plugin's network guard; the guest network and VPN-only firewall are what cover both discovery and playback. Random untrusted proxies would expand, not reduce, the threat model.
To enforce public IP restrictions at the actual app layer, a future native Nuvio build would need a DNS resolver filtering private, loopback, link-local, multicast, unspecified and special-use addresses on every connection (including redirects), no network fallback, and the same restrictions for playback and subtitle requests. This is not implemented by this repository.

Sources:
- Android VPN guidance: https://developer.android.com/develop/connectivity/vpn
- OpenWrt modern pbr documentation: https://docs.mossdef.org/pbr/
- OpenWrt package: https://github.com/openwrt/packages/tree/master/net/pbr
