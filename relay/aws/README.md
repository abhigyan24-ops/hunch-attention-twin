# Relay on AWS

One small Lightsail server (Ubuntu, Caddy for TLS, the relay as a systemd service). The phone and
laptop only need it when they are on different networks. On the same Wi-Fi they talk directly.

## Cost

| Item | Price |
| :--- | :--- |
| Lightsail Linux, 0.5 GB, public IPv4 | $5 a month |
| Static address while attached, 1 TB or less of transfer, TLS certificate, budget alert | included or free |

About $60 a year before tax. Prices from the
[Lightsail bundle list](https://docs.aws.amazon.com/lightsail/latest/userguide/amazon-lightsail-bundles.html),
read on 29 December 2026; some regions include less transfer.

**Credits.** AWS promotional credits usually pay for this, but each credit lists the services it covers.
In the AWS console open *Billing and Cost Management → Credits* and check that Lightsail is listed
under applicable products, and note the expiry date. Unused credit is lost when it expires.

## Set up

1. Sign in to the AWS console and choose the **Mumbai (ap-south-1)** region.
2. Open **CloudShell** (the `>_` icon in the top bar).
3. Run, with your own email:

   ```bash
   git clone https://github.com/abhigyan24-ops/hunch-attention-twin.git
   bash hunch-attention-twin/relay/aws/deploy.sh you@example.com
   ```

4. It ends with `Your relay address: wss://…/ws`. In the Windows app open **Connect**, choose
   *Use a relay server instead*, and enter it. Enter the same address in the phone app's Settings.
   A phone already paired over Wi-Fi has to be unpaired first.

The script makes a $10 monthly budget first. It emails you at 80% of actual cost and when the month is
forecast to pass 100%, counting cost before credits. A budget only warns; it does not stop anything, and
it covers everything in the account, not only the relay.

Other settings: `REGION=us-east-1`, `BUDGET_USD=20`, `DOMAIN=relay.example.com` (point the domain at
the static address yourself), `REF=<commit or branch>`.

## Look after it

- Ubuntu installs its own security updates.
- Update the relay: connect from the Lightsail console, then
  `sudo bash /root/bootstrap.sh <host name> main`. Paired devices reconnect by themselves.
- Logs: `sudo journalctl -u dhyan-relay -n 100`. They hold no message contents.
- Remove everything: `bash hunch-attention-twin/relay/aws/teardown.sh`.

## Limits

The relay forwards end-to-end encrypted frames and cannot read them. It is open to anyone who finds the
address, within caps on rooms, connections and message rate. The default host name uses the free
[sslip.io](https://sslip.io) name service; use your own domain for a relay other people depend on.
