import React, { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { CheckCircle2, Clock, Minus, Plus, ShoppingBag, Star, UtensilsCrossed } from 'lucide-react';
import { api, extractApiError } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { useNotifications } from '../context/NotificationContext';
import { RailLoader } from '../components/RailLoader';
import { formatCurrency } from '../utils/format';

interface MenuItem {
  id: string;
  name: string;
  description: string;
  price: number;
  isVeg: boolean;
  prepMinutes: number;
  category: string;
}

interface Vendor {
  id: string;
  stationCode: string;
  stationName: string;
  restaurantName: string;
  cuisine: string;
  rating: number;
  deliveryWindowMin: number;
  menu: MenuItem[];
}

interface FoodOrder {
  id: string;
  orderCode: string;
  trainNumber: string;
  trainName: string;
  stationCode: string;
  stationName: string;
  vendorName: string;
  coach: string;
  seatNumber: string;
  items: { itemId: string; name: string; price: number; quantity: number }[];
  subtotal: number;
  deliveryFee: number;
  gst: number;
  totalAmount: number;
  etaMinutes: number;
  status: 'PLACED' | 'PREPARING' | 'READY_AT_PLATFORM' | 'DELIVERED_TO_SEAT';
}

const ORDER_STEPS: FoodOrder['status'][] = [
  'PLACED',
  'PREPARING',
  'READY_AT_PLATFORM',
  'DELIVERED_TO_SEAT',
];

export const FoodDeliveryPage: React.FC = () => {
  const { user } = useAuth();
  const { notify } = useToast();
  const { refreshNotifications } = useNotifications();

  const [vendors, setVendors] = useState<Vendor[]>([]);
  const [selectedStation, setSelectedStation] = useState<string>('ALL');
  const [selectedVendor, setSelectedVendor] = useState<Vendor | null>(null);
  const [cart, setCart] = useState<Record<string, number>>({});
  const [orders, setOrders] = useState<FoodOrder[]>([]);

  const [trainNumber, setTrainNumber] = useState('12952');
  const [trainName, setTrainName] = useState('Capital Blue Express');
  const [coach, setCoach] = useState('B1');
  const [seatNumber, setSeatNumber] = useState('14');
  const [loading, setLoading] = useState(true);
  const [placing, setPlacing] = useState(false);

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const vRes = await api.get<{ vendors: Vendor[] }>('/food/vendors');
      const vList = vRes.data.vendors || [];
      setVendors(vList);
      setSelectedVendor((prev) => prev || vList[0] || null);
      if (user) {
        const oRes = await api.get<{ orders: FoodOrder[] }>('/food/orders/my');
        setOrders(oRes.data.orders || []);
      }
    } catch (err) {
      notify({ title: 'Could not load station kitchens', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [user, notify]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const stationOptions = Array.from(new Set(vendors.map((v) => v.stationCode)));
  const visibleVendors = selectedStation === 'ALL' ? vendors : vendors.filter((v) => v.stationCode === selectedStation);

  const changeQty = (vendor: Vendor, itemId: string, delta: number) => {
    if (selectedVendor && selectedVendor.id !== vendor.id) {
      setCart({});
      setSelectedVendor(vendor);
    } else if (!selectedVendor) {
      setSelectedVendor(vendor);
    }
    setCart((prev) => {
      const next = Math.max(0, (prev[itemId] || 0) + delta);
      const copy = { ...prev };
      if (next === 0) delete copy[itemId];
      else copy[itemId] = next;
      return copy;
    });
  };

  const cartItems = selectedVendor
    ? selectedVendor.menu
        .filter((m) => (cart[m.id] || 0) > 0)
        .map((m) => ({ ...m, qty: cart[m.id] }))
    : [];
  const subtotal = cartItems.reduce((acc, item) => acc + item.price * item.qty, 0);
  const deliveryFee = subtotal === 0 ? 0 : subtotal >= 300 ? 0 : 25;
  const gst = Math.round(subtotal * 0.05);
  const grandTotal = subtotal + deliveryFee + gst;

  const handlePlaceOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      notify({ title: 'Sign in required', description: 'Please sign in to place a food order.', tone: 'info' });
      return;
    }
    if (!selectedVendor || cartItems.length === 0) return;
    setPlacing(true);
    try {
      const res = await api.post<{ order: FoodOrder }>('/food/orders', {
        trainNumber,
        trainName,
        vendorId: selectedVendor.id,
        coach,
        seatNumber,
        items: cartItems.map((i) => ({ itemId: i.id, quantity: i.qty })),
      });
      setOrders((prev) => [res.data.order, ...prev]);
      setCart({});
      await refreshNotifications();
      notify({
        title: `Order ${res.data.order.orderCode} placed`,
        description: `Delivering to Coach ${coach}, Seat ${seatNumber} at ${selectedVendor.stationCode}.`,
        tone: 'success',
      });
    } catch (err) {
      notify({ title: 'Order failed', description: extractApiError(err, 'Try again.'), tone: 'error' });
    } finally {
      setPlacing(false);
    }
  };

  const handleAdvanceStatus = async (order: FoodOrder) => {
    const idx = ORDER_STEPS.indexOf(order.status);
    if (idx < 0 || idx >= ORDER_STEPS.length - 1) return;
    const next = ORDER_STEPS[idx + 1];
    try {
      const res = await api.patch<{ order: FoodOrder }>(`/food/orders/${order.id}/status`, { status: next });
      setOrders((prev) => prev.map((o) => (o.id === order.id ? res.data.order : o)));
      await refreshNotifications();
      notify({ title: `Order ${order.orderCode}`, description: `Status updated to ${next.replace(/_/g, ' ')}.`, tone: 'info' });
    } catch (err) {
      notify({ title: 'Could not update order', description: extractApiError(err, 'Try again.'), tone: 'error' });
    }
  };

  if (loading) {
    return (
      <div className="max-w-[1280px] mx-auto px-4 py-12">
        <RailLoader label="Loading station restaurants and menus..." />
      </div>
    );
  }

  return (
    <div className="max-w-[1280px] mx-auto px-4 sm:px-6 lg:px-8 py-8 lg:py-10">
      <div className="pb-6 border-b border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold text-[#EA580C] tracking-wide">On-Seat Dining · Demo Station Kitchens</p>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#0B1F3A] dark:text-white mt-1">
            Railway Food Delivery
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-300 max-w-2xl">
            Browse verified station restaurants, pick fresh regional dishes, and receive hot meals directly at your coach and seat number.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedStation('ALL')}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
              selectedStation === 'ALL'
                ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                : 'bg-white dark:bg-[#0B1F3A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
            }`}
          >
            All Stations
          </button>
          {stationOptions.map((code) => (
            <button
              key={code}
              type="button"
              onClick={() => setSelectedStation(code)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-lg border cursor-pointer ${
                selectedStation === code
                  ? 'bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white border-[#0B1F3A] dark:border-[#1D4ED8]'
                  : 'bg-white dark:bg-[#0B1F3A] text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
              }`}
            >
              {code}
            </button>
          ))}
        </div>
      </div>

      <div className="mt-8 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Vendor Menus */}
        <div className="lg:col-span-8 space-y-5">
          {visibleVendors.map((vendor) => (
            <section
              key={vendor.id}
              className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden"
            >
              <div className="px-6 py-4 bg-slate-50 dark:bg-[#061325] border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{vendor.stationCode}</span>
                    <span aria-hidden="true">·</span>
                    <span>{vendor.stationName}</span>
                    <span aria-hidden="true">·</span>
                    <span className="inline-flex items-center gap-0.5 text-amber-600 dark:text-amber-400 font-semibold">
                      <Star className="w-3.5 h-3.5 fill-current" /> {vendor.rating}
                    </span>
                  </div>
                  <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                    {vendor.restaurantName}
                  </h2>
                </div>
                <span className="text-xs text-slate-500 dark:text-slate-400 inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5" /> Est. {vendor.deliveryWindowMin} min
                </span>
              </div>

              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                {vendor.menu.map((item) => {
                  const qty = selectedVendor?.id === vendor.id ? cart[item.id] || 0 : 0;
                  return (
                    <div key={item.id} className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 text-xs">
                          <span
                            className={`font-semibold ${
                              item.isVeg ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'
                            }`}
                          >
                            {item.isVeg ? 'Veg' : 'Non-Veg'}
                          </span>
                          <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">·</span>
                          <span className="text-slate-500 dark:text-slate-400">{item.category}</span>
                        </div>
                        <h3 className="font-display font-bold text-[#0B1F3A] dark:text-white mt-0.5">
                          {item.name}
                        </h3>
                        <p className="text-xs text-slate-600 dark:text-slate-300 mt-1 max-w-lg">
                          {item.description}
                        </p>
                      </div>

                      <div className="flex items-center gap-4 shrink-0">
                        <span className="font-mono font-bold text-[#0B1F3A] dark:text-white tabular-nums">
                          {formatCurrency(item.price)}
                        </span>
                        {qty === 0 ? (
                          <button
                            type="button"
                            onClick={() => changeQty(vendor, item.id, 1)}
                            className="px-3.5 py-1.5 text-xs font-semibold text-white bg-[#EA580C] hover:bg-[#C2410C] rounded-lg transition-colors cursor-pointer"
                          >
                            Add
                          </button>
                        ) : (
                          <div className="flex items-center gap-2 bg-slate-100 dark:bg-[#061325] rounded-lg p-1">
                            <button
                              type="button"
                              onClick={() => changeQty(vendor, item.id, -1)}
                              className="w-7 h-7 rounded-md bg-white dark:bg-[#0B1F3A] flex items-center justify-center cursor-pointer"
                              aria-label="Remove one"
                            >
                              <Minus className="w-3.5 h-3.5" />
                            </button>
                            <span className="font-mono text-xs font-bold w-4 text-center">{qty}</span>
                            <button
                              type="button"
                              onClick={() => changeQty(vendor, item.id, 1)}
                              className="w-7 h-7 rounded-md bg-white dark:bg-[#0B1F3A] flex items-center justify-center cursor-pointer"
                              aria-label="Add one"
                            >
                              <Plus className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>

        {/* Cart & Seat Delivery Panel */}
        <aside className="lg:col-span-4 space-y-5 lg:sticky lg:top-20">
          <form
            onSubmit={handlePlaceOrder}
            className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4"
          >
            <h2 className="font-display text-lg font-bold text-[#0B1F3A] dark:text-white flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-[#EA580C]" />
              Delivery Tray
            </h2>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Train No.</label>
                <input
                  required
                  value={trainNumber}
                  onChange={(e) => setTrainNumber(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Train Name</label>
                <input
                  required
                  value={trainName}
                  onChange={(e) => setTrainName(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Coach</label>
                <input
                  required
                  value={coach}
                  onChange={(e) => setCoach(e.target.value.toUpperCase())}
                  className="w-full h-9 px-2.5 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg uppercase"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">Seat No.</label>
                <input
                  required
                  value={seatNumber}
                  onChange={(e) => setSeatNumber(e.target.value)}
                  className="w-full h-9 px-2.5 font-mono text-xs bg-slate-50 dark:bg-[#061325] text-[#0B1F3A] dark:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
                />
              </div>
            </div>

            {cartItems.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-500 dark:text-slate-400">
                <UtensilsCrossed className="w-6 h-6 mx-auto mb-2 opacity-60" />
                Add items from a station kitchen to build your tray.
              </div>
            ) : (
              <>
                <div className="text-xs font-medium text-[#1D4ED8] dark:text-blue-400">
                  From {selectedVendor?.restaurantName} ({selectedVendor?.stationCode})
                </div>
                <ul className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {cartItems.map((ci) => (
                    <li key={ci.id} className="py-2 flex justify-between gap-2">
                      <span className="text-[#0B1F3A] dark:text-slate-100">{ci.qty}× {ci.name}</span>
                      <span className="font-mono font-semibold tabular-nums">{formatCurrency(ci.price * ci.qty)}</span>
                    </li>
                  ))}
                </ul>
                <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-1 text-xs tabular-nums">
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>Subtotal</span><span>{formatCurrency(subtotal)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>Platform delivery</span><span>{deliveryFee === 0 ? 'Free' : formatCurrency(deliveryFee)}</span>
                  </div>
                  <div className="flex justify-between text-slate-500 dark:text-slate-400">
                    <span>GST (5%)</span><span>{formatCurrency(gst)}</span>
                  </div>
                  <div className="flex justify-between pt-2 text-sm font-bold text-[#0B1F3A] dark:text-white">
                    <span>Total</span><span className="font-mono text-[#EA580C]">{formatCurrency(grandTotal)}</span>
                  </div>
                </div>
              </>
            )}

            {!user ? (
              <Link
                to="/login?redirect=/food-delivery"
                className="w-full h-10 rounded-xl bg-[#0B1F3A] dark:bg-[#1D4ED8] text-white text-xs font-semibold inline-flex items-center justify-center"
              >
                Sign In to Order Food
              </Link>
            ) : (
              <button
                type="submit"
                disabled={placing || cartItems.length === 0}
                className="w-full h-10 rounded-xl bg-[#EA580C] hover:bg-[#C2410C] disabled:bg-slate-300 dark:disabled:bg-slate-700 text-white text-xs font-semibold transition-colors cursor-pointer"
              >
                {placing ? 'Placing Order...' : 'Place Seat-Delivery Order'}
              </button>
            )}
          </form>

          {orders.length > 0 && (
            <div className="bg-white dark:bg-[#0B1F3A] border border-slate-200 dark:border-slate-800 rounded-2xl p-5 space-y-4">
              <h3 className="font-display text-base font-bold text-[#0B1F3A] dark:text-white">
                Order Tracking
              </h3>
              {orders.map((order) => (
                <div key={order.id} className="p-3.5 rounded-xl bg-slate-50 dark:bg-[#061325] space-y-2">
                  <div className="flex justify-between items-center text-xs">
                    <span className="font-mono font-bold text-[#1D4ED8] dark:text-blue-400">{order.orderCode}</span>
                    <span className="font-semibold text-[#EA580C]">{order.status.replace(/_/g, ' ')}</span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300">
                    {order.vendorName} · {order.stationCode} → Coach {order.coach}, Seat {order.seatNumber}
                  </p>
                  <div className="w-full h-1.5 bg-slate-200 dark:bg-slate-700 rounded-full overflow-hidden">
                    <div
                      className="h-full bg-[#EA580C] transition-all duration-300"
                      style={{
                        width: `${((ORDER_STEPS.indexOf(order.status) + 1) / ORDER_STEPS.length) * 100}%`,
                      }}
                    />
                  </div>
                  {order.status !== 'DELIVERED_TO_SEAT' ? (
                    <button
                      type="button"
                      onClick={() => handleAdvanceStatus(order)}
                      className="text-[11px] font-semibold text-[#1D4ED8] dark:text-blue-400 hover:underline cursor-pointer"
                    >
                      Simulate next delivery stage →
                    </button>
                  ) : (
                    <p className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                      <CheckCircle2 className="w-3.5 h-3.5" /> Delivered to your seat
                    </p>
                  )}
                </div>
              ))}
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};
