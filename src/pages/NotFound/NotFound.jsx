import { Link } from "react-router-dom";
import Button from "../../components/Button/Button";
import "./NotFound.css";

function NotFound(){
    return <main className="not-found">
         <p className="eyebrow">404 · Wrong turn</p>
         <h1>This path doesn’t add up.</h1>
         <p>Let’s get you back to a question worth solving.</p>
         <Link to="/">
           <Button>Back to home</Button>
         </Link>
      </main>
}

export default NotFound;
