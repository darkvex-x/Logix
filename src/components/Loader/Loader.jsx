import "./Loader.css";
function Loader({ label = "Loading" }) { 
    return <div className="loader" role="status">
        <span />
        <span className="sr-only">{label}</span>
        </div>; 
}

export default Loader;
