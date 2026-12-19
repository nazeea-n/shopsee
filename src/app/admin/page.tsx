"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";
import { formatPrice } from "@/lib/utils";

type Category = { id: string; name: string; slug: string };
type Product = { id:string;slug:string;name:string;brand:string;category_id:string;description:string;full_description:string;price:number;original_price:number;rating:number;review_count:number;stock:number;image_url:string|null;sizes:string[];colors:string[];is_active:boolean };
type Order = { id:string;order_reference:string;status:string;total_amount:number;customer_name:string;phone:string;created_at:string;order_items:{product_name:string;quantity:number;size:string|null;color:string|null}[] };
type Stats = { orders:number;products:number;customers:number;revenue:number };
type ProductForm = Omit<Product,"image_url"> & { image_url:string };
const emptyProduct: ProductForm = { id:"",slug:"",name:"",brand:"",category_id:"",description:"",full_description:"",price:0,original_price:0,rating:0,review_count:0,stock:0,image_url:"",sizes:[],colors:[],is_active:true };

export default function AdminPage() {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [stats, setStats] = useState<Stats>({orders:0,products:0,customers:0,revenue:0});
  const [tab, setTab] = useState<"products"|"orders"|"categories">("products");
  const [productForm, setProductForm] = useState<ProductForm>(emptyProduct);
  const [categoryName, setCategoryName] = useState("");
  const [categorySlug, setCategorySlug] = useState("");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [loading, setLoading] = useState(true);
  const [accessDenied, setAccessDenied] = useState(false);

  const load = useCallback(async () => {
    setError("");
    const [catalogResponse, ordersResponse] = await Promise.all([fetch("/api/admin/products"),fetch("/api/admin/orders")]);
    const catalog = await catalogResponse.json() as {error?:string;products?:Product[];categories?:Category[]};
    const orderData = await ordersResponse.json() as {error?:string;orders?:Order[];stats?:Stats};
    if (!catalogResponse.ok || !ordersResponse.ok) {
      setError(catalog.error ?? orderData.error ?? "Administrator access is required.");
      setAccessDenied(catalogResponse.status === 401 || catalogResponse.status === 403 || ordersResponse.status === 401 || ordersResponse.status === 403);
      setLoading(false); return;
    }
    setProducts(catalog.products ?? []);setCategories(catalog.categories ?? []);
    setOrders(orderData.orders ?? []);if(orderData.stats)setStats(orderData.stats);setLoading(false);
  }, []);
  useEffect(() => {
    if (!isSupabaseConfigured()) { setError("Configure Supabase and sign in with a verified administrator account."); setAccessDenied(true); setLoading(false); return; }
    void load().catch((cause:unknown) => { setError(cause instanceof Error ? cause.message : "Could not load admin data.");setLoading(false); });
  }, [load]);

  const submitProduct = async (event:React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();setError("");setMessage("");
    if (productForm.original_price < productForm.price) { setError("Original price must be greater than or equal to sale price.");return; }
    const editing = products.some((product)=>product.id===productForm.id);
    const payload={...productForm,sizes:productForm.sizes,colors:productForm.colors,image_url:productForm.image_url||null};
    const response=await fetch(editing?`/api/admin/products/${encodeURIComponent(productForm.id)}`:"/api/admin/products",{
      method:editing?"PATCH":"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(editing?payload:{...payload,id:productForm.id||`custom-${crypto.randomUUID()}`}),
    });
    const result=await response.json() as {error?:string};
    if(!response.ok){setError(result.error??"Could not save product.");return;}
    setMessage(editing?"Product updated.":"Product added.");setProductForm(emptyProduct);await load();
  };

  const uploadImage = async (file:File) => {
    setError("");
    if (!file.type.startsWith("image/") || file.size > 5*1024*1024) { setError("Choose an image under 5 MB.");return; }
    const supabase=createClient();
    const path=`${crypto.randomUUID()}-${file.name.replace(/[^a-zA-Z0-9._-]/g,"-")}`;
    const {error:uploadError}=await supabase.storage.from("products").upload(path,file,{upsert:false,contentType:file.type});
    if(uploadError){setError(uploadError.message);return;}
    const {data}=supabase.storage.from("products").getPublicUrl(path);
    setProductForm((current)=>({...current,image_url:data.publicUrl}));setMessage("Product image uploaded.");
  };

  const deleteProduct = async (product:Product) => {
    if(!window.confirm(`Delete "${product.name}"?`))return;
    const response=await fetch(`/api/admin/products/${encodeURIComponent(product.id)}`,{method:"DELETE"});
    const result=await response.json() as {error?:string};
    if(!response.ok){setError(result.error??"Could not delete product.");return;}
    setMessage("Product deleted.");await load();
  };

  const updateStatus = async (order:Order,status:string) => {
    const response=await fetch("/api/admin/orders",{method:"PATCH",headers:{"Content-Type":"application/json"},body:JSON.stringify({order_id:order.id,status})});
    const result=await response.json() as {error?:string};
    if(!response.ok){setError(result.error??"Could not update order.");return;}
    setOrders((current)=>current.map((item)=>item.id===order.id?{...item,status}:item));setMessage(`Order ${order.order_reference} updated.`);
  };

  const addCategory=async(event:React.FormEvent<HTMLFormElement>)=>{
    event.preventDefault();setError("");setMessage("");
    const response=await fetch("/api/admin/categories",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({name:categoryName,slug:categorySlug,description:"A SHOPSEE collection."})});
    const result=await response.json() as {error?:string};
    if(!response.ok){setError(result.error??"Could not create category.");return;}
    setCategoryName("");setCategorySlug("");setMessage("Category added.");await load();
  };

  const deleteCategory=async(category:Category)=>{
    if(!window.confirm(`Remove "${category.name}"?`))return;
    const response=await fetch(`/api/admin/categories/${category.id}`,{method:"DELETE"});
    const result=await response.json() as {error?:string};
    if(!response.ok){setError(result.error??"Could not remove category.");return;}
    setMessage("Category removed.");await load();
  };

  if(loading)return <div className="container empty-state loading-state" role="status">Checking your administrator access…</div>;
  if(accessDenied)return <div className="container"><div className="page-intro"><p className="eyebrow">SHOPSEE control room</p><h1>Admin dashboard</h1></div><div className="empty-state"><h2>Admin access required</h2><p>{error}</p><Link className="button-primary" href="/login">Sign in</Link></div></div>;
  return <div className="container"><div className="page-intro"><p className="eyebrow">SHOPSEE control room</p><h1>Admin dashboard</h1><p>Manage the catalogue, orders and stock in one place.</p></div>
    <>
      {error&&<p className="form-error" role="alert">{error}</p>}{message&&<p className="form-success" role="status">{message}</p>}
      <div className="admin-grid"><div className="admin-stat"><span>Total products</span><strong>{stats.products}</strong></div><div className="admin-stat"><span>Total orders</span><strong>{stats.orders}</strong></div><div className="admin-stat"><span>Customers</span><strong>{stats.customers}</strong></div><div className="admin-stat"><span>Revenue</span><strong>{formatPrice(stats.revenue)}</strong></div></div>
      <nav className="admin-tabs"><button className={tab==="products"?"active":""} onClick={()=>setTab("products")}>Products &amp; stock</button><button className={tab==="orders"?"active":""} onClick={()=>setTab("orders")}>Orders</button><button className={tab==="categories"?"active":""} onClick={()=>setTab("categories")}>Categories</button></nav>
      {tab==="products"&&<div className="admin-content"><section className="checkout-panel"><h2>{products.some((item)=>item.id===productForm.id)?"Edit product":"Add a product"}</h2><form onSubmit={submitProduct}>
        <div className="two-column"><div className="form-field"><label htmlFor="product-name">Product name</label><input id="product-name" required value={productForm.name} onChange={(event)=>setProductForm({...productForm,name:event.target.value,slug:productForm.id?productForm.slug:event.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"")})}/></div><div className="form-field"><label htmlFor="product-id">Product ID (for new item)</label><input id="product-id" placeholder="Generated automatically" value={productForm.id} onChange={(event)=>setProductForm({...productForm,id:event.target.value})}/></div></div>
        <div className="two-column"><div className="form-field"><label htmlFor="product-brand">Brand</label><input id="product-brand" required value={productForm.brand} onChange={(event)=>setProductForm({...productForm,brand:event.target.value})}/></div><div className="form-field"><label htmlFor="product-category">Category</label><select id="product-category" required value={productForm.category_id} onChange={(event)=>setProductForm({...productForm,category_id:event.target.value})}><option value="">Select a category</option>{categories.map((category)=><option value={category.id} key={category.id}>{category.name}</option>)}</select></div></div>
        <div className="form-field"><label htmlFor="product-description">Description</label><textarea id="product-description" rows={3} value={productForm.description} onChange={(event)=>setProductForm({...productForm,description:event.target.value})}/></div>
        <div className="form-field"><label htmlFor="product-full-description">Full description</label><textarea id="product-full-description" rows={5} value={productForm.full_description} onChange={(event)=>setProductForm({...productForm,full_description:event.target.value})}/></div>
        <div className="two-column">{(["price","original_price","rating","review_count","stock"] as const).map((field)=><div className="form-field" key={field}><label htmlFor={`product-${field}`}>{field.replace("_"," ")}</label><input id={`product-${field}`} type="number" min="0" step={field==="rating"?"0.1":"1"} max={field==="rating"?5:undefined} value={productForm[field]} onChange={(event)=>setProductForm({...productForm,[field]:Number(event.target.value)})}/></div>)}</div>
        <div className="form-field"><label htmlFor="product-image">Product image</label><input id="product-image" type="file" accept="image/png,image/jpeg,image/webp" onChange={(event)=>{const file=event.target.files?.[0];if(file)void uploadImage(file)}}/><input id="product-image-url" style={{marginTop:8}} aria-label="Image URL" placeholder="Or paste a public image URL" value={productForm.image_url} onChange={(event)=>setProductForm({...productForm,image_url:event.target.value})}/>{productForm.image_url&&<div className="admin-image-preview"><Image src={productForm.image_url} alt="Product preview" fill unoptimized sizes="100px"/></div>}</div>
        <div className="two-column"><div className="form-field"><label htmlFor="product-sizes">Available sizes (optional)</label><input id="product-sizes" placeholder="Leave blank when not applicable" value={productForm.sizes.join(", ")} onChange={(event)=>setProductForm({...productForm,sizes:event.target.value.split(",").map((value)=>value.trim()).filter(Boolean)})}/></div><div className="form-field"><label htmlFor="product-colors">Available colours (optional)</label><input id="product-colors" placeholder="Leave blank when not applicable" value={productForm.colors.join(", ")} onChange={(event)=>setProductForm({...productForm,colors:event.target.value.split(",").map((value)=>value.trim()).filter(Boolean)})}/></div></div>
        <label className="filter-option"><input type="checkbox" checked={productForm.is_active} onChange={(event)=>setProductForm({...productForm,is_active:event.target.checked})}/>Visible in shop</label><div className="admin-form-actions"><button className="button-primary">{products.some((item)=>item.id===productForm.id)?"Save changes":"Add product"}</button>{products.some((item)=>item.id===productForm.id)&&<button type="button" className="button-outline" onClick={()=>setProductForm(emptyProduct)}>Cancel edit</button>}</div>
      </form></section>
      <h2 className="admin-subheading">Catalogue and stock</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Product</th><th>Brand</th><th>Price</th><th>Stock</th><th>Status</th><th>Actions</th></tr></thead><tbody>{products.map((product)=><tr key={product.id}><td>{product.name}</td><td>{product.brand}</td><td>{formatPrice(product.price)}</td><td>{product.stock}</td><td>{product.is_active?"Active":"Hidden"}</td><td><div className="inline-actions"><button onClick={()=>{setProductForm({...product,image_url:product.image_url??""});window.scrollTo({top:0,behavior:"smooth"})}}>Edit</button><button onClick={()=>void deleteProduct(product)}>Delete</button></div></td></tr>)}</tbody></table></div></div>}
      {tab==="orders"&&<div className="admin-content"><h2 className="admin-subheading">Customer orders</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Reference</th><th>Customer</th><th>Date</th><th>Items</th><th>Total</th><th>Status</th><th>Update status</th></tr></thead><tbody>{orders.map((order)=><tr key={order.id}><td>{order.order_reference}</td><td>{order.customer_name}<br/>{order.phone}</td><td>{new Date(order.created_at).toLocaleDateString()}</td><td>{order.order_items.map((item,index)=><div key={`${item.product_name}-${index}`}>{item.quantity} × {item.product_name}{(item.size||item.color)&&<small className="muted-note">{[item.size&&`Size: ${item.size}`,item.color&&`Colour: ${item.color}`].filter(Boolean).join(" · ")}</small>}</div>)}</td><td>{formatPrice(Number(order.total_amount))}</td><td><span className="status-pill">{order.status}</span></td><td><select aria-label={`Update status for ${order.order_reference}`} value={order.status} onChange={(event)=>void updateStatus(order,event.target.value)}>{["pending","confirmed","processing","shipped","delivered","cancelled"].map((status)=><option key={status}>{status}</option>)}</select></td></tr>)}</tbody></table></div>{!orders.length&&<p>No orders yet.</p>}</div>}
      {tab==="categories"&&<div className="admin-content"><section className="checkout-panel"><h2>Add category</h2><form onSubmit={addCategory}><div className="two-column"><div className="form-field"><label htmlFor="category-name">Name</label><input id="category-name" required value={categoryName} onChange={(event)=>{setCategoryName(event.target.value);setCategorySlug(event.target.value.toLowerCase().trim().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,""))}}/></div><div className="form-field"><label htmlFor="category-slug">URL slug</label><input id="category-slug" required pattern="[a-z0-9-]+" value={categorySlug} onChange={(event)=>setCategorySlug(event.target.value)}/></div></div><button className="button-primary">Add category</button></form></section><h2 className="admin-subheading">Shop categories</h2><div className="table-wrap"><table className="data-table"><thead><tr><th>Name</th><th>URL slug</th><th>Actions</th></tr></thead><tbody>{categories.map((category)=><tr key={category.id}><td>{category.name}</td><td>{category.slug}</td><td><button className="button-outline button-small" onClick={()=>void deleteCategory(category)}>Remove</button></td></tr>)}</tbody></table></div></div>}
    </>
  </div>;
}
