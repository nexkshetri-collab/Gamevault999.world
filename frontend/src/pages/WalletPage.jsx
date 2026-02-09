import { useState, useRef, useEffect, useMemo } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  ArrowDownLeft,
  ArrowUpRight,
  Building,
  Smartphone,
  QrCode,
  Check,
  Clock,
  X,
  Copy,
  Image as ImageIcon,
  CreditCard,
  Bitcoin,
  DollarSign,
  AtSign,
  Tag,
  Timer,
  Link,
  RefreshCw,
  Info,
} from "lucide-react";
import { TopHeader, PageTransition } from "@/components/layout/Navigation";
import { useApp } from "@/context/AppContext";
import { showToast } from "@/components/shared/UXComponents";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Input } from "@/components/ui/input";
import { useSearchParams, useNavigate } from "react-router-dom";
import {
  getPaymentMethods,
  createDeposit,
  createWithdrawal,
  getTransactionHistory,
} from "@/services/walletService";
import api from "@/services/api";

/**
 * ✅ IMPORTANT (Your screenshots confirm):
 * Images are served from: http://127.0.0.1:8001/api/uploads/...
 *
 * Your frontend uses proxy "/api" -> backend.
 * So QR should be loaded via:
 *  - /api/uploads/...   (best for local CRA proxy)
 *  - OR full URL if backend returns it
 */

/** Join URLs safely */
const joinUrl = (a, b) => {
  const left = String(a || "").replace(/\/+$/, "");
  const right = String(b || "").replace(/^\/+/, "");
  if (!left) return `/${right}`;
  return `${left}/${right}`;
};

/** Best base for images */
const resolveServerImageUrl = (value) => {
  if (!value) return null;

  const raw =
    typeof value === "string"
      ? value
      : value?.url ||
        value?.path ||
        value?.src ||
        value?.href ||
        value?.location ||
        null;

  if (!raw) return null;

  const v = String(raw).trim();
  if (!v) return null;

  if (/^https?:\/\//i.test(v) || v.startsWith("data:")) return v;
  if (v.startsWith("/api/")) return v;

  if (
    v.startsWith("/uploads/") ||
    v.startsWith("/upload/") ||
    v.startsWith("/files/") ||
    v.startsWith("/static/")
  ) {
    return `/api${v}`;
  }

  if (/^(uploads|upload|files|static)\//i.test(v)) {
    return `/api/${v}`;
  }

  if (v.includes("uploads/")) {
    const idx = v.indexOf("uploads/");
    return `/api/${v.slice(idx)}`;
  }

  if (v.startsWith("/")) return `/api${v}`;
  return `/api/${v}`;
};

/** QR extractor (current backend uses qr_image_url) */
const extractQrRawValue = (method) => {
  if (!method) return null;
  return method.qr_image_url || null;
};

// Wallet Summary Strip
function WalletSummaryStrip() {
  const { wallet } = useApp();

  const cashBalance = wallet?.balance ?? 0;
  const playCredits = wallet?.playCredits ?? 0;
  const pendingAmount = wallet?.pending ?? 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="glass-card rounded-2xl p-4 lg:p-6"
      data-testid="wallet-summary-strip"
    >
      <div className="grid grid-cols-3 gap-4 lg:gap-8">
        <div className="text-center">
          <p className="text-xs lg:text-sm text-gray-400 mb-1">Cash Balance</p>
          <p className="text-lg lg:text-2xl font-bold text-white">
            ${(cashBalance || 0).toLocaleString()}
          </p>
        </div>
        <div className="text-center border-x border-white/10">
          <p className="text-xs lg:text-sm text-gray-400 mb-1">Play Credits</p>
          <p className="text-lg lg:text-2xl font-bold text-cyan-400">
            {(playCredits || 0).toLocaleString()}
          </p>
        </div>
        <div className="text-center">
          <p className="text-xs lg:text-sm text-gray-400 mb-1">Pending</p>
          <p className="text-lg lg:text-2xl font-bold text-amber-400">
            ${pendingAmount || 0}
          </p>
        </div>
      </div>
    </motion.div>
  );
}

// Promo Code Section for Deposit Flow
function PromoCodeSection({ appliedPromo, setAppliedPromo }) {
  const [promoCode, setPromoCode] = useState("");
  const [isApplying, setIsApplying] = useState(false);
  const navigate = useNavigate();

  const handleApply = async () => {
    if (!promoCode.trim()) {
      showToast.error("Enter Code", "Please enter a promo code");
      return;
    }

    setIsApplying(true);

    try {
      const response = await api.post("/promo/redeem", null, {
        params: { code: promoCode.toUpperCase() },
      });
      if (response.success) {
        setAppliedPromo({ code: promoCode.toUpperCase(), ...response });
        showToast.success(
          "Promo Applied!",
          response.message || "Promo code applied successfully"
        );
        setPromoCode("");
      } else {
        showToast.error(
          "Invalid Code",
          response.message || "This promo code is not valid or has expired"
        );
      }
    } catch (error) {
      const message =
        error.response?.data?.detail ||
        error.response?.data?.message ||
        "This promo code is not valid or has expired";
      showToast.error("Invalid Code", message);
    } finally {
      setIsApplying(false);
    }
  };

  const handleRemove = () => {
    setAppliedPromo(null);
    showToast.info("Promo Removed", "Promo code has been removed");
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      className="p-4 bg-violet-500/10 rounded-xl border border-violet-500/20"
      data-testid="promo-code-section"
    >
      <div className="flex items-center gap-2 mb-3">
        <Tag className="w-4 h-4 text-violet-400" />
        <span className="text-sm font-medium text-gray-300">Promo Code</span>
        <button
          onClick={() => navigate("/rules/bonuses")}
          className="ml-auto text-xs text-violet-400 hover:text-violet-300 flex items-center gap-1"
        >
          <Link className="w-3 h-3" />
          Promo Terms
        </button>
      </div>

      {appliedPromo ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center justify-between p-3 bg-emerald-500/10 rounded-lg border border-emerald-500/30"
        >
          <div className="flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-400" />
            <div>
              <p className="text-sm font-bold text-emerald-400">
                {appliedPromo.code}
              </p>
              <p className="text-xs text-gray-400">
                {appliedPromo.bonus} {appliedPromo.benefit}
              </p>
            </div>
          </div>
          <button
            onClick={handleRemove}
            className="p-1.5 rounded-lg bg-white/5 hover:bg-white/10"
          >
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </motion.div>
      ) : (
        <div className="flex gap-2">
          <Input
            type="text"
            value={promoCode}
            onChange={(e) => setPromoCode(e.target.value.toUpperCase())}
            placeholder="Enter code"
            className="flex-1 bg-white/5 border-white/10 text-white uppercase"
            data-testid="promo-input"
          />
          <motion.button
            whileTap={{ scale: 0.95 }}
            onClick={handleApply}
            disabled={isApplying}
            className="px-4 py-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 text-violet-400 font-medium text-sm disabled:opacity-50 transition-colors"
            data-testid="apply-promo-btn"
          >
            {isApplying ? "..." : "Apply"}
          </motion.button>
        </div>
      )}
    </motion.div>
  );
}

// Icon mapping for payment methods
const paymentIcons = {
  building: Building,
  card: CreditCard,
  bitcoin: Bitcoin,
  dollar: DollarSign,
  at: AtSign,
};

// Payment Method Card with Fee/Bonus info + "QR Available" hint
function PaymentMethodCard({ method, selected, onSelect, flow }) {
  const Icon = paymentIcons[method.icon] || Smartphone;

  const feeOrBonus =
    flow === "deposit" ? method.depositBonus : method.withdrawFee;
  const feeColor =
    flow === "deposit"
      ? method.depositBonus !== "None" && method.depositBonus !== "N/A"
        ? "text-emerald-400"
        : "text-gray-500"
      : method.withdrawFee === "Free"
      ? "text-emerald-400"
      : "text-amber-400";

  const qrSrc = resolveServerImageUrl(extractQrRawValue(method));

  return (
    <motion.button
      whileTap={{ scale: 0.96 }}
      onClick={() => onSelect(method)}
      className={`w-full glass-card rounded-xl p-3 flex items-center gap-3 transition-all ${
        selected ? "ring-2 ring-violet-500 glow-purple" : "hover:bg-white/5"
      }`}
      data-testid={`payment-method-${method.id}`}
    >
      <div
        className={`w-9 h-9 rounded-xl flex items-center justify-center ${
          selected ? "bg-violet-500/30" : "bg-white/10"
        }`}
      >
        <Icon
          className={`w-4 h-4 ${
            selected ? "text-violet-400" : "text-gray-400"
          }`}
        />
      </div>

      <div className="flex-1 text-left min-w-0">
        <div className="flex items-center gap-2">
          <p className="text-sm font-semibold text-white truncate">
            {method.name}
          </p>
          {flow === "deposit" && qrSrc && (
            <span className="text-[10px] px-2 py-0.5 rounded-full bg-violet-500/15 text-violet-300 border border-violet-500/20">
              QR
            </span>
          )}
        </div>

        <div className="flex items-center gap-2">
          <p className="text-xs text-gray-500 truncate">
            {method.accountNumber}
          </p>
          <span className={`text-xs font-medium ${feeColor}`}>
            {feeOrBonus}
          </span>
        </div>
      </div>

      {selected && (
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          className="w-5 h-5 rounded-full bg-violet-500 flex items-center justify-center"
        >
          <Check className="w-3 h-3 text-white" />
        </motion.div>
      )}
    </motion.button>
  );
}

// QR Preview Modal
function QrPreviewModal({ method, onClose }) {
  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    showToast.success("Copied!", "Account info copied to clipboard");
  };

  if (!method) return null;

  const qrSrc = resolveServerImageUrl(extractQrRawValue(method));

  return (
    <AnimatePresence>
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        exit={{ opacity: 0 }}
        className="fixed inset-0 bg-black/70 backdrop-blur-sm z-50"
        onClick={onClose}
      />
      <motion.div
        initial={{ opacity: 0, scale: 0.9, y: 50 }}
        animate={{ opacity: 1, scale: 1, y: 0 }}
        exit={{ opacity: 0, scale: 0.9, y: 50 }}
        className="fixed left-4 right-4 top-1/2 -translate-y-1/2 z-50 glass-card rounded-2xl p-6 max-w-sm mx-auto"
        data-testid="qr-preview-modal"
      >
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-bold text-white">{method.name}</h3>
          <button
            onClick={onClose}
            className="p-2 rounded-lg bg-white/5 hover:bg-white/10 tap-scale"
          >
            <X className="w-5 h-5 text-gray-400" />
          </button>
        </div>

        {qrSrc ? (
          <div className="bg-white rounded-xl p-4 mb-4">
            <img
              src={qrSrc}
              alt={`${method.name} QR`}
              className="w-full aspect-square object-contain"
            />
          </div>
        ) : (
          <div className="p-4 mb-4 rounded-xl bg-white/5 border border-white/10">
            <div className="flex items-start gap-2">
              <Info className="w-4 h-4 text-amber-400 mt-0.5" />
              <div>
                <p className="text-sm text-white font-semibold">
                  No QR uploaded
                </p>
                <p className="text-xs text-gray-400 mt-1">
                  Admin hasn’t uploaded a QR image for this method yet.
                </p>
              </div>
            </div>
          </div>
        )}

        <div className="space-y-3">
          <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
            <div>
              <p className="text-xs text-gray-400">Account / Address</p>
              <p className="text-sm font-semibold text-white">
                {method.accountNumber}
              </p>
            </div>
            <button
              onClick={() => copyToClipboard(method.accountNumber)}
              className="p-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 tap-scale"
            >
              <Copy className="w-4 h-4 text-violet-400" />
            </button>
          </div>

          <div className="p-3 bg-white/5 rounded-xl">
            <p className="text-xs text-gray-400">Account Name</p>
            <p className="text-sm font-semibold text-white">
              {method.accountName}
            </p>
          </div>
        </div>
      </motion.div>
    </AnimatePresence>
  );
}

// Proof Uploader
function ProofUploader({ onUpload, preview, setPreview, required = true }) {
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef(null);

  const handleFileSelect = (e) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onloadend = () => {
        setPreview(reader.result);
        setUploading(true);
        setTimeout(() => {
          setUploading(false);
          onUpload(file);
          showToast.success(
            "Upload Complete",
            "Proof image ready for submission"
          );
        }, 500);
      };
      reader.readAsDataURL(file);
    }
  };

  return (
    <div className="space-y-2" data-testid="proof-uploader">
      <label className="text-sm font-medium text-gray-300">
        Upload Proof {required ? "(Required)" : "(Optional)"}
      </label>

      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleFileSelect}
        className="hidden"
      />

      {preview ? (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
          className={`relative rounded-xl overflow-hidden ${
            uploading ? "animate-pulse" : "ring-2 ring-emerald-500/50"
          }`}
        >
          <img
            src={preview}
            alt="Proof"
            className="w-full aspect-video object-cover"
          />
          {uploading && (
            <div className="absolute inset-0 bg-black/50 flex items-center justify-center">
              <div className="w-8 h-8 border-2 border-white/30 border-t-white rounded-full animate-spin" />
            </div>
          )}
          {!uploading && (
            <button
              onClick={() => fileInputRef.current?.click()}
              className="absolute bottom-2 right-2 px-3 py-1.5 rounded-lg bg-black/60 text-white text-xs font-medium hover:bg-black/80"
            >
              Change
            </button>
          )}
        </motion.div>
      ) : (
        <button
          onClick={() => fileInputRef.current?.click()}
          className="w-full aspect-video rounded-xl border-2 border-dashed border-white/20 flex flex-col items-center justify-center gap-2 hover:border-violet-500/50 hover:bg-violet-500/5 transition-colors tap-scale"
        >
          <div className="w-12 h-12 rounded-xl bg-white/5 flex items-center justify-center">
            <ImageIcon className="w-6 h-6 text-gray-400" />
          </div>
          <p className="text-sm text-gray-400">Tap to upload proof</p>
        </button>
      )}
    </div>
  );
}

// Payout Details Form with structured fields
function PayoutDetailsForm({ method, payoutDetails, setPayoutDetails }) {
  if (!method || !method.payoutFields) return null;

  return (
    <motion.div
      initial={{ opacity: 0, height: 0 }}
      animate={{ opacity: 1, height: "auto" }}
      exit={{ opacity: 0, height: 0 }}
      className="space-y-3"
      data-testid="payout-details-form"
    >
      <label className="text-sm font-medium text-gray-300">
        Your Payout Details
      </label>
      {method.payoutFields.map((field) => (
        <div key={field.name} className="space-y-1">
          <label className="text-xs text-gray-400">
            {field.label} {field.required && "*"}
          </label>
          <Input
            type={field.type || "text"}
            value={payoutDetails[field.name] || field.defaultValue || ""}
            onChange={(e) =>
              setPayoutDetails({
                ...payoutDetails,
                [field.name]: e.target.value,
              })
            }
            placeholder={field.placeholder}
            disabled={field.disabled}
            className="bg-white/5 border-white/10 text-white disabled:opacity-50"
            data-testid={`payout-field-${field.name}`}
          />
        </div>
      ))}
    </motion.div>
  );
}

// Processing Time Info
function ProcessingTimeInfo({ method, type }) {
  return (
    <div className="p-3 bg-amber-500/10 rounded-xl border border-amber-500/20 flex items-start gap-2">
      <Timer className="w-4 h-4 text-amber-400 mt-0.5 flex-shrink-0" />
      <div>
        <p className="text-sm text-amber-300 font-medium">
          Average {type} processing:{" "}
          <span className="text-white">
            {method?.processingTime || "5–30 minutes"}
          </span>
        </p>
        {type === "withdrawal" && method?.withdrawFee && (
          <p className="text-xs text-gray-400 mt-1">
            Fee:{" "}
            <span
              className={
                method.withdrawFee === "Free"
                  ? "text-emerald-400"
                  : "text-amber-400"
              }
            >
              {method.withdrawFee}
            </span>
          </p>
        )}
      </div>
    </div>
  );
}

// Confirmation Screen
function ConfirmationScreen({
  type,
  amount,
  method,
  payoutDetails,
  proofImage,
  appliedPromo,
  onConfirm,
  onBack,
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-4"
    >
      <div className="glass-card rounded-2xl p-5 space-y-4">
        <h3 className="text-lg font-bold text-white">
          Confirm {type === "deposit" ? "Deposit" : "Withdrawal"}
        </h3>

        <div className="space-y-3">
          <div className="flex justify-between py-2 border-b border-white/10">
            <span className="text-gray-400">Amount</span>
            <span className="font-bold text-white">
              ${parseFloat(amount).toLocaleString()}
            </span>
          </div>

          <div className="flex justify-between py-2 border-b border-white/10">
            <span className="text-gray-400">Method</span>
            <span className="font-semibold text-violet-400">
              {method?.name}
            </span>
          </div>

          {type === "deposit" && appliedPromo && (
            <div className="flex justify-between py-2 border-b border-white/10">
              <span className="text-gray-400">Promo Code</span>
              <span className="font-semibold text-emerald-400">
                {appliedPromo.code} ({appliedPromo.bonus})
              </span>
            </div>
          )}

          {type === "deposit" &&
            method?.depositBonus &&
            method.depositBonus !== "None" &&
            method.depositBonus !== "N/A" && (
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-gray-400">Method Bonus</span>
                <span className="font-semibold text-emerald-400">
                  {method.depositBonus}
                </span>
              </div>
            )}

          {type === "withdraw" && (
            <>
              <div className="flex justify-between py-2 border-b border-white/10">
                <span className="text-gray-400">Fee</span>
                <span
                  className={`font-semibold ${
                    method?.withdrawFee === "Free"
                      ? "text-emerald-400"
                      : "text-amber-400"
                  }`}
                >
                  {method?.withdrawFee}
                </span>
              </div>

              {payoutDetails && Object.keys(payoutDetails).length > 0 && (
                <div className="py-2 border-b border-white/10">
                  <span className="text-gray-400 text-sm">Payout To:</span>
                  <div className="mt-1 space-y-1">
                    {Object.entries(payoutDetails)
                      .filter(([_, v]) => v)
                      .map(([key, value]) => (
                        <p key={key} className="text-sm text-white font-medium">
                          {value}
                        </p>
                      ))}
                  </div>
                </div>
              )}
            </>
          )}

          {proofImage && (
            <div className="py-2">
              <span className="text-gray-400 text-sm">Proof Attached:</span>
              <img
                src={proofImage}
                alt="Proof"
                className="mt-2 w-full max-w-[200px] aspect-video object-cover rounded-lg"
              />
            </div>
          )}
        </div>

        <ProcessingTimeInfo method={method} type={type} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button
          onClick={onBack}
          className="py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
        >
          Back
        </button>
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={onConfirm}
          className="py-3 rounded-xl gradient-primary text-white font-bold glow-purple"
          data-testid="confirm-submit-btn"
        >
          Submit Request
        </motion.button>
      </div>
    </motion.div>
  );
}

// Success Screen
function SuccessScreen({ type, amount, method, onReset }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      <div className="glass-card rounded-2xl p-6 text-center">
        <motion.div
          initial={{ scale: 0 }}
          animate={{ scale: 1 }}
          transition={{ type: "spring", bounce: 0.5 }}
          className="w-16 h-16 rounded-full bg-emerald-500/20 flex items-center justify-center mx-auto mb-4"
        >
          <Check className="w-8 h-8 text-emerald-400" />
        </motion.div>
        <h3 className="text-xl font-bold text-white mb-2">
          Request Submitted!
        </h3>
        <p className="text-sm text-gray-400">
          Your {type} request for{" "}
          <span className="text-white font-semibold">${amount}</span> via{" "}
          <span className="text-violet-400">{method?.name}</span> is being
          processed.
        </p>
        <p className="text-xs text-amber-400 mt-3">
          Expected processing: {method?.processingTime || "5–30 minutes"}
        </p>
      </div>

      <button
        onClick={onReset}
        className="w-full py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
      >
        Create Another Request
      </button>
    </motion.div>
  );
}

// ✅ Nice UI: Selected method "Payment Details" card (shows QR + copy)
function SelectedMethodDetails({ method, flow, onOpenQr }) {
  if (!method) return null;

  const qrSrc = resolveServerImageUrl(extractQrRawValue(method));
  const canShowQr = flow === "deposit" && !!qrSrc;

  return (
    <div className="glass-card rounded-2xl p-4 border border-violet-500/15">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="text-xs text-gray-400">Selected Method</p>
          <p className="text-sm font-semibold text-white truncate">
            {method.name}
          </p>
          <p className="text-xs text-gray-500 truncate mt-1">
            {method.accountNumber}
          </p>
        </div>

        {flow === "deposit" && (
          <button
            onClick={() => {
              if (!qrSrc) {
                showToast.info(
                  "No QR Available",
                  "Admin has not uploaded a QR image for this method yet."
                );
                return;
              }
              onOpenQr?.(method);
            }}
            className="px-3 py-2 rounded-xl bg-white/5 hover:bg-white/10 text-gray-200 text-xs font-semibold flex items-center gap-2"
          >
            <QrCode className="w-4 h-4" />
            {qrSrc ? "View QR" : "No QR"}
          </button>
        )}
      </div>

      {canShowQr && (
        <div className="mt-4 grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
          <div className="bg-white rounded-xl p-3 flex items-center justify-center">
            <img
              src={qrSrc}
              alt="QR Code"
              className="w-full max-w-[160px] aspect-square object-contain"
            />
          </div>

          <div className="space-y-2">
            <div className="p-3 bg-white/5 rounded-xl flex items-center justify-between gap-2">
              <div className="min-w-0">
                <p className="text-xs text-gray-400">Account / Address</p>
                <p className="text-sm font-semibold text-white truncate">
                  {method.accountNumber}
                </p>
              </div>
              <button
                onClick={() => {
                  navigator.clipboard.writeText(method.accountNumber);
                  showToast.success("Copied!", "Account copied to clipboard");
                }}
                className="p-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30 flex-shrink-0"
              >
                <Copy className="w-4 h-4 text-violet-400" />
              </button>
            </div>

            {method.accountName && (
              <div className="p-3 bg-white/5 rounded-xl">
                <p className="text-xs text-gray-400">Account Name</p>
                <p className="text-sm font-semibold text-white">
                  {method.accountName}
                </p>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// Transaction Form (Deposit or Withdraw)
function TransactionForm({ type }) {
  const { refreshWallet, wallet } = useApp();
  const [step, setStep] = useState(1);
  const [amount, setAmount] = useState("");
  const [selectedMethod, setSelectedMethod] = useState(null);
  const [showQr, setShowQr] = useState(null);
  const [proofImage, setProofImage] = useState(null);
  const [proofPreview, setProofPreview] = useState(null);
  const [payoutDetails, setPayoutDetails] = useState({});
  const [appliedPromo, setAppliedPromo] = useState(null);
  const [availableMethods, setAvailableMethods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);

  // Load payment methods from API
  useEffect(() => {
    const loadMethods = async () => {
      try {
        setLoading(true);
        const methods = await getPaymentMethods(type);
        setAvailableMethods(methods || []);
      } catch (e) {
        console.warn("Failed to load payment methods:", e);
        setAvailableMethods([]);
      } finally {
        setLoading(false);
      }
    };
    loadMethods();
  }, [type]);

  const selectedQrSrc = useMemo(
    () => resolveServerImageUrl(extractQrRawValue(selectedMethod)),
    [selectedMethod]
  );

  // ✅ helper: ensure withdraw required fields are filled (prevents backend 400)
  const withdrawRequiredOk = useMemo(() => {
    if (type !== "withdraw") return true;
    const fields = selectedMethod?.payoutFields || [];
    const required = fields.filter((f) => f?.required);
    if (required.length === 0) {
      // keep old behavior if backend didn't provide payoutFields properly
      return !!payoutDetails?.accountName?.trim();
    }
    return required.every((f) => String(payoutDetails?.[f.name] || "").trim());
  }, [type, selectedMethod, payoutDetails]);

  const canProceed = () => {
    if (step === 1) return selectedMethod && amount && parseFloat(amount) > 0;
    if (step === 2) {
      if (type === "withdraw") return withdrawRequiredOk;
      return true;
    }
    return true;
  };

  // ✅ FIXED WITHDRAW FLOW:
  // - DO NOT POST to /uploads/withdraw (it returns 405 in your backend)
  // - Use existing createWithdrawal() service (same pattern as createDeposit)
  const submitWithdrawUsingService = async ({
    amountNum,
    methodId,
    payoutDetailsObj,
    proofFile,
  }) => {
    // createWithdrawal should handle the correct backend endpoint + encoding.
    // If proof upload is supported, pass proofFile (File). If not, backend should ignore it.
    const resp = await createWithdrawal({
      amount: amountNum,
      methodId,
      payoutDetails: payoutDetailsObj || {},
      proofImage: proofFile || null,
    });
    return resp;
  };

  const handleSubmit = async () => {
    if (submitting) return;

    const amountNum = parseFloat(amount);
    if (!amountNum || amountNum <= 0) {
      showToast.error("Invalid Amount", "Amount must be greater than 0");
      return;
    }

    if (type === "withdraw" && amountNum > (wallet?.balance || 0)) {
      showToast.error(
        "Insufficient Balance",
        "You cannot withdraw more than your balance"
      );
      return;
    }

    if (type === "withdraw" && !withdrawRequiredOk) {
      showToast.error(
        "Missing Details",
        "Please fill all required payout details"
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      let result;

      if (type === "deposit") {
        result = await createDeposit({
          amount: amountNum,
          methodId: selectedMethod.id,
          proofImage,
          notes: appliedPromo?.code ? `Promo: ${appliedPromo.code}` : undefined,
        });
      } else {
        // ✅ FIXED: withdraw now uses createWithdrawal (no broken /uploads/withdraw call)
        result = await submitWithdrawUsingService({
          amountNum,
          methodId: selectedMethod.id,
          payoutDetailsObj: payoutDetails,
          proofFile: proofImage, // optional
        });
      }

      if (result?.success !== false) {
        setStep(4);
        showToast.success(
          `${type === "deposit" ? "Deposit" : "Withdrawal"} Request Created`,
          result?.message ||
            `Your request for $${amount} is being processed. Avg time: 5-30 minutes.`
        );
        await refreshWallet();
      } else {
        setError(result?.error || "Request failed");
        showToast.error("Request Failed", result?.error || "Please try again");
      }
    } catch (e) {
      const msg =
        e?.response?.data?.detail ||
        e?.response?.data?.message ||
        e?.message ||
        "Request failed";
      setError(msg);
      showToast.error("Error", msg);
    } finally {
      setSubmitting(false);
    }
  };

  const handleNext = () => {
    if (step === 3) handleSubmit();
    else setStep(step + 1);
  };

  const handleReset = () => {
    setStep(1);
    setAmount("");
    setSelectedMethod(null);
    setProofImage(null);
    setProofPreview(null);
    setPayoutDetails({});
    setAppliedPromo(null);
  };

  if (step === 4) {
    return (
      <SuccessScreen
        type={type}
        amount={amount}
        method={selectedMethod}
        onReset={handleReset}
      />
    );
  }

  if (step === 3) {
    return (
      <ConfirmationScreen
        type={type}
        amount={amount}
        method={selectedMethod}
        payoutDetails={type === "withdraw" ? payoutDetails : null}
        proofImage={proofPreview}
        appliedPromo={type === "deposit" ? appliedPromo : null}
        onConfirm={handleNext}
        onBack={() => setStep(2)}
      />
    );
  }

  return (
    <div className="space-y-5 pb-24">
      {/* Step Indicator */}
      <div className="flex items-center gap-2 mb-4">
        {[1, 2].map((s) => (
          <div key={s} className="flex items-center gap-2">
            <div
              className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-bold ${
                step >= s
                  ? "bg-violet-500 text-white"
                  : "bg-white/10 text-gray-500"
              }`}
            >
              {s}
            </div>
            {s < 2 && (
              <div
                className={`w-8 h-0.5 ${
                  step > s ? "bg-violet-500" : "bg-white/10"
                }`}
              />
            )}
          </div>
        ))}
        <span className="text-xs text-gray-400 ml-2">
          {step === 1 ? "Select Method & Amount" : "Enter Details"}
        </span>
      </div>

      {step === 1 && (
        <>
          {/* Amount Input */}
          <div className="space-y-2">
            <label className="text-sm font-medium text-gray-300">Amount</label>
            <div className="relative">
              <span className="absolute left-4 top-1/2 -translate-y-1/2 text-lg text-gray-400">
                $
              </span>
              <Input
                type="number"
                value={amount}
                onChange={(e) => setAmount(e.target.value)}
                placeholder="0.00"
                className="pl-8 h-14 text-xl font-bold bg-white/5 border-white/10 text-white"
                data-testid={`${type}-amount-input`}
              />
            </div>
          </div>

          {/* Payment Methods */}
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-sm font-medium text-gray-300">
                Select Payment Method
              </label>
              <span className="text-xs text-gray-500">
                {type === "deposit" ? "Bonus" : "Fee"} shown
              </span>
            </div>

            {loading ? (
              <div
                className="glass-card rounded-xl p-6 flex items-center justify-center gap-3"
                data-testid="payment-methods-loading"
              >
                <div className="w-5 h-5 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
                <span className="text-sm text-gray-400">
                  Loading payment methods...
                </span>
              </div>
            ) : availableMethods.length === 0 ? (
              <div
                className="glass-card rounded-xl p-6 text-center"
                data-testid="payment-methods-empty"
              >
                <CreditCard className="w-10 h-10 text-gray-600 mx-auto mb-3" />
                <p className="text-sm text-gray-400">
                  No payment methods available
                </p>
                <p className="text-xs text-gray-500 mt-1">
                  Please contact support for assistance
                </p>
              </div>
            ) : (
              <div
                className="grid grid-cols-1 lg:grid-cols-2 gap-2"
                data-testid="payment-methods-list"
              >
                {availableMethods.map((method) => {
                  const qrSrc = resolveServerImageUrl(
                    extractQrRawValue(method)
                  );
                  return (
                    <div key={method.id} className="flex items-center gap-2">
                      <div className="flex-1">
                        <PaymentMethodCard
                          method={method}
                          selected={selectedMethod?.id === method.id}
                          onSelect={setSelectedMethod}
                          flow={type}
                        />
                      </div>

                      {type === "deposit" && (
                        <button
                          onClick={() => {
                            if (!qrSrc) {
                              showToast.info(
                                "No QR Available",
                                "Admin has not uploaded a QR image for this method yet."
                              );
                              return;
                            }
                            setShowQr(method);
                          }}
                          className="p-3 rounded-xl bg-white/5 hover:bg-white/10 tap-scale flex-shrink-0"
                          title={qrSrc ? "View QR" : "No QR"}
                        >
                          <QrCode
                            className={`w-5 h-5 ${
                              qrSrc ? "text-violet-300" : "text-gray-600"
                            }`}
                          />
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {selectedMethod && (
            <SelectedMethodDetails
              method={selectedMethod}
              flow={type}
              onOpenQr={(m) => setShowQr(m)}
            />
          )}
        </>
      )}

      {step === 2 && (
        <>
          <div className="p-4 bg-violet-500/10 rounded-xl border border-violet-500/20">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xs text-gray-400">Method</p>
                <p className="text-sm font-semibold text-white">
                  {selectedMethod?.name}
                </p>
              </div>
              <div className="text-right">
                <p className="text-xs text-gray-400">Amount</p>
                <p className="text-lg font-bold text-violet-400">${amount}</p>
              </div>
            </div>
          </div>

          {type === "deposit" && (
            <>
              {selectedQrSrc ? (
                <div className="space-y-2">
                  <label className="text-sm font-medium text-gray-300">
                    Send to this address
                  </label>
                  <div className="bg-white rounded-xl p-4 max-w-[250px] mx-auto">
                    <img
                      src={selectedQrSrc}
                      alt="QR Code"
                      className="w-full aspect-square object-contain"
                    />
                  </div>
                  <div className="flex items-center justify-between p-3 bg-white/5 rounded-xl">
                    <div className="flex-1 truncate">
                      <p className="text-xs text-gray-400">Account</p>
                      <p className="text-sm font-medium text-white truncate">
                        {selectedMethod?.accountNumber}
                      </p>
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(
                          selectedMethod?.accountNumber || ""
                        );
                        showToast.success(
                          "Copied!",
                          "Account copied to clipboard"
                        );
                      }}
                      className="p-2 rounded-lg bg-violet-500/20 hover:bg-violet-500/30"
                    >
                      <Copy className="w-4 h-4 text-violet-400" />
                    </button>
                  </div>
                </div>
              ) : (
                <div className="p-4 rounded-xl bg-white/5 border border-white/10">
                  <div className="flex items-start gap-2">
                    <Info className="w-4 h-4 text-amber-400 mt-0.5" />
                    <div>
                      <p className="text-sm text-white font-semibold">
                        QR not available
                      </p>
                      <p className="text-xs text-gray-400 mt-1">
                        Admin hasn’t uploaded a QR for this payment method.
                      </p>
                    </div>
                  </div>
                </div>
              )}

              <ProofUploader
                onUpload={setProofImage}
                preview={proofPreview}
                setPreview={setProofPreview}
              />
            </>
          )}

          {type === "withdraw" && (
            <>
              <PayoutDetailsForm
                method={selectedMethod}
                payoutDetails={payoutDetails}
                setPayoutDetails={setPayoutDetails}
              />
              <ProofUploader
                onUpload={setProofImage}
                preview={proofPreview}
                setPreview={setProofPreview}
                required={false}
              />
              <ProcessingTimeInfo method={selectedMethod} type="withdrawal" />
            </>
          )}
        </>
      )}

      {/* Navigation Buttons */}
      <div className="flex gap-3">
        {step > 1 && (
          <button
            onClick={() => setStep(step - 1)}
            className="flex-1 py-3 rounded-xl bg-white/5 hover:bg-white/10 text-white font-medium transition-colors"
          >
            Back
          </button>
        )}
        <motion.button
          whileTap={{ scale: 0.98 }}
          onClick={handleNext}
          disabled={!canProceed()}
          className={`flex-1 py-3 rounded-xl text-white font-bold transition-all ${
            canProceed()
              ? "gradient-primary glow-purple"
              : "bg-white/10 text-gray-500 cursor-not-allowed"
          }`}
          data-testid={`${type}-next-btn`}
        >
          {step === 2 ? "Review & Submit" : "Continue"}
        </motion.button>
      </div>

      {showQr && (
        <QrPreviewModal method={showQr} onClose={() => setShowQr(null)} />
      )}
    </div>
  );
}

// Quick Stats Card (Desktop)
function QuickStatsCard() {
  const { wallet, refreshWallet } = useApp();
  const [refreshing, setRefreshing] = useState(false);

  const totalDeposits = wallet?.totalDeposits ?? 0;
  const totalWithdrawals = wallet?.totalWithdrawals ?? 0;
  const totalWinnings = wallet?.totalWinnings ?? 0;
  const pendingWithdrawals = wallet?.pendingWithdrawals ?? wallet?.pending ?? 0;

  const handleRefresh = async () => {
    setRefreshing(true);
    await refreshWallet();
    setRefreshing(false);
  };

  return (
    <div className="hidden lg:block glass-card rounded-2xl p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-400">Quick Stats</h3>
        <button
          onClick={handleRefresh}
          disabled={refreshing}
          className="p-1 rounded hover:bg-white/10 transition-colors"
          data-testid="refresh-stats-btn"
        >
          <RefreshCw
            className={`w-3 h-3 text-gray-400 ${
              refreshing ? "animate-spin" : ""
            }`}
          />
        </button>
      </div>
      <div className="space-y-2">
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Total Deposits</span>
          <span className="text-white font-medium">
            ${(totalDeposits || 0).toLocaleString()}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Total Withdrawals</span>
          <span className="text-rose-400 font-medium">
            ${(totalWithdrawals || 0).toLocaleString()}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Total Winnings</span>
          <span className="text-emerald-400 font-medium">
            ${(totalWinnings || 0).toLocaleString()}
          </span>
        </div>
        <div className="flex justify-between text-sm">
          <span className="text-gray-400">Pending Withdrawals</span>
          <span className="text-amber-400 font-medium">
            ${pendingWithdrawals || 0}
          </span>
        </div>
      </div>
    </div>
  );
}

// Transaction History Component
function TransactionHistory() {
  const [transactions, setTransactions] = useState([]);
  const [loading, setLoading] = useState(true);
  const navigate = useNavigate();

  useEffect(() => {
    const loadTransactions = async () => {
      try {
        const txs = await getTransactionHistory();
        setTransactions(Array.isArray(txs) ? txs : []);
      } catch (e) {
        console.warn("Failed to load transactions:", e);
      } finally {
        setLoading(false);
      }
    };
    loadTransactions();
  }, []);

  const displayTxs = transactions.slice(0, 5);

  const getTypeIcon = (type) => {
    const normalizedType = type?.toLowerCase();
    switch (normalizedType) {
      case "game_load":
      case "load":
        return {
          icon: ArrowUpRight,
          color: "text-amber-400",
          bg: "bg-amber-500/20",
        };
      case "game_redeem":
      case "redeem":
        return {
          icon: ArrowDownLeft,
          color: "text-emerald-400",
          bg: "bg-emerald-500/20",
        };
      case "deposit":
        return {
          icon: ArrowDownLeft,
          color: "text-emerald-400",
          bg: "bg-emerald-500/20",
        };
      case "withdrawal":
        return {
          icon: ArrowUpRight,
          color: "text-amber-400",
          bg: "bg-amber-500/20",
        };
      default:
        return { icon: Clock, color: "text-gray-400", bg: "bg-white/10" };
    }
  };

  const formatType = (type) => {
    const normalizedType = type?.toLowerCase();
    switch (normalizedType) {
      case "game_load":
      case "load":
        return "Game Load";
      case "game_redeem":
      case "redeem":
        return "Game Redeem";
      case "deposit":
        return "Deposit";
      case "withdrawal":
        return "Withdrawal";
      default:
        return type || "Unknown";
    }
  };

  return (
    <div
      className="glass-card rounded-2xl p-4 space-y-3"
      data-testid="transaction-history"
    >
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-gray-400">
          Recent Transactions
        </h3>
        <button
          onClick={() => navigate("/transactions")}
          className="text-xs text-violet-400 hover:text-violet-300"
        >
          See All →
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-4">
          <div className="w-5 h-5 border-2 border-violet-500/30 border-t-violet-500 rounded-full animate-spin" />
        </div>
      ) : transactions.length === 0 ? (
        <p className="text-sm text-gray-500 text-center py-4">
          No transactions yet
        </p>
      ) : (
        <div className="space-y-2 max-h-[300px] overflow-y-auto">
          {displayTxs.map((tx, index) => {
            const { icon: Icon, color, bg } = getTypeIcon(tx.type);
            const isPositive = tx.amount > 0;
            return (
              <motion.div
                key={tx.id || index}
                initial={{ opacity: 0, x: -10 }}
                animate={{ opacity: 1, x: 0 }}
                transition={{ delay: index * 0.03 }}
                className="flex items-center gap-3 p-2 bg-white/5 rounded-lg"
              >
                <div
                  className={`w-8 h-8 rounded-lg ${bg} flex items-center justify-center`}
                >
                  <Icon className={`w-4 h-4 ${color}`} />
                </div>
                <div className="flex-1 min-w-0">
                  <p className="text-sm font-medium text-white truncate">
                    {formatType(tx.type)}
                  </p>
                  <p className="text-xs text-gray-500">
                    {tx.source && (
                      <span className="text-violet-400">{tx.source} • </span>
                    )}
                    {tx.created_at
                      ? new Date(tx.created_at).toLocaleDateString()
                      : "Recent"}
                  </p>
                </div>
                <p
                  className={`text-sm font-bold ${
                    isPositive ? "text-emerald-400" : "text-amber-400"
                  }`}
                >
                  {isPositive ? "+" : ""}${Math.abs(tx.amount).toLocaleString()}
                </p>
              </motion.div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// Wallet Page Component
export default function WalletPage() {
  const [searchParams] = useSearchParams();
  const defaultTab = searchParams.get("tab") || "deposit";
  const { refreshWallet } = useApp();

  useEffect(() => {
    refreshWallet();
    const handleFocus = () => refreshWallet();
    window.addEventListener("focus", handleFocus);
    return () => window.removeEventListener("focus", handleFocus);
  }, [refreshWallet]);

  return (
    <PageTransition>
      <TopHeader title="Wallet" />
      <main
        className="max-w-5xl mx-auto px-4 py-4 safe-bottom"
        data-testid="wallet-page"
      >
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
          <div className="lg:col-span-1 space-y-4">
            <WalletSummaryStrip />
            <QuickStatsCard />
            <TransactionHistory />
          </div>

          <div className="lg:col-span-2">
            <Tabs defaultValue={defaultTab} className="w-full">
              <TabsList className="w-full grid grid-cols-2 bg-white/5 p-1 rounded-xl mb-5">
                <TabsTrigger
                  value="deposit"
                  className="rounded-lg data-[state=active]:bg-gradient-to-r data-[state=active]:from-emerald-500/20 data-[state=active]:to-green-500/20 data-[state=active]:text-emerald-400"
                  data-testid="deposit-tab"
                >
                  <ArrowDownLeft className="w-4 h-4 mr-2" />
                  Deposit
                </TabsTrigger>
                <TabsTrigger
                  value="withdraw"
                  className="rounded-lg data-[state=active]:bg-gradient-to-r data-[state=active]:from-amber-500/20 data-[state=active]:to-orange-500/20 data-[state=active]:text-amber-400"
                  data-testid="withdraw-tab"
                >
                  <ArrowUpRight className="w-4 h-4 mr-2" />
                  Withdraw
                </TabsTrigger>
              </TabsList>

              <TabsContent value="deposit">
                <TransactionForm type="deposit" />
              </TabsContent>

              <TabsContent value="withdraw">
                <TransactionForm type="withdraw" />
              </TabsContent>
            </Tabs>
          </div>
        </div>
      </main>
    </PageTransition>
  );
}
