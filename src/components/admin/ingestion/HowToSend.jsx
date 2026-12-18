import { useState } from "react";
import { BASE_URL } from "../../../api/client.js";
import { copyText } from "../../../utils/ingestion.js";
import Icon from "../../shared/Icon.jsx";
import { ghostBtn, panel } from "../../shared/ui.js";

const PATH = "/api/v1/webhooks/data-principals/batch";

const SAMPLE_BODY = `{
  "batchId": "5b0c7f0e-1d0b-4a43-9a3e-2f6f5d9d1a01",
  "sourceSystem": "College ERP",
  "isFinalBatch": true,
  "records": [
    {
      "externalReferenceId": "S-1001",
      "fullName": "Asha Rao",
      "email": "asha@example.com",
      "phoneNumber": "9876543210",
      "dateOfBirth": "2004-05-17"
    }
  ]
}`;

function CodeBlock({ title, text }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        if (await copyText(text)) {
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        }
    };
    return (
        <div>
            <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-semibold text-ink-2">{title}</p>
                <button type="button" onClick={copy} className={`${ghostBtn} !px-3 !py-1.5 !text-xs`}>
                    <Icon name={copied ? "check" : "copy"} className="h-3.5 w-3.5" />
                    {copied ? "Copied" : "Copy"}
                </button>
            </div>
            <pre className="mt-1.5 overflow-x-auto rounded-xl border border-line bg-soft p-4 font-mono text-xs leading-relaxed text-ink-2">{text}</pre>
        </div>
    );
}

// Plain-language instructions for the team that runs the other system.
export default function HowToSend() {
    const origin = BASE_URL || (typeof window !== "undefined" ? window.location.origin : "");
    const url = `${origin}${PATH}`;
    const curl = `BODY='{"batchId":"5b0c7f0e-1d0b-4a43-9a3e-2f6f5d9d1a01","isFinalBatch":true,"records":[{"externalReferenceId":"S-1001","email":"asha@example.com"}]}'
SIG=$(printf '%s' "$BODY" | openssl dgst -sha256 -hmac "$SIGNING_SECRET" -hex | sed 's/^.* //')
curl -i "${url}" \\
  -H "X-Provider-Key: $PROVIDER_KEY" \\
  -H "X-Kavach-Signature: $SIG" \\
  -H "Content-Type: application/json" \\
  --data-binary "$BODY"`;

    return (
        <section className={`${panel} space-y-5 p-6`}>
            <div>
                <h2 className="text-lg font-semibold">How a system sends people</h2>
                <p className="mt-0.5 max-w-2xl text-xs text-muted">Share this with the team that runs the other system. If its database sits behind a firewall, install the Kavach on-prem agent instead: it uses the same key and secret and sends over outbound HTTPS only.</p>
            </div>

            <dl className="grid gap-x-8 gap-y-4 text-sm sm:grid-cols-2">
                <div className="sm:col-span-2">
                    <dt className="text-xs font-semibold text-ink-2">Send a POST request to</dt>
                    <dd className="mt-1 break-all font-mono text-xs text-ink-3">{url}</dd>
                </div>
                <div>
                    <dt className="text-xs font-semibold text-ink-2">Header X-Provider-Key</dt>
                    <dd className="mt-1 text-ink-3">The provider key from the list above.</dd>
                </div>
                <div>
                    <dt className="text-xs font-semibold text-ink-2">Header X-Kavach-Signature</dt>
                    <dd className="mt-1 text-ink-3">HMAC-SHA256 of the exact request body, using the signing secret, written as hex.</dd>
                </div>
            </dl>

            <ul className="list-disc space-y-1.5 pl-5 text-sm text-ink-3">
                <li>Up to 10,000 people per request. Send the large load in several requests.</li>
                <li>On the first request leave out <span className="font-mono text-xs">jobId</span>. Kavach answers with one; put it in every later request and set <span className="font-mono text-xs">isFinalBatch</span> to true on the last one.</li>
                <li>Answer <span className="font-mono text-xs">202</span> means the people are safely stored. If you get 503, wait a few seconds and send the same batch again: repeating a <span className="font-mono text-xs">batchId</span> never creates duplicates.</li>
                <li>Every person needs an <span className="font-mono text-xs">externalReferenceId</span> or an <span className="font-mono text-xs">email</span>. Rows that fail checks are skipped and listed under the load.</li>
            </ul>

            <CodeBlock title="Example request body" text={SAMPLE_BODY} />
            <CodeBlock title="Example with curl" text={curl} />
        </section>
    );
}
